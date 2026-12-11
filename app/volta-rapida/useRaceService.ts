"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {Match,PublicRoom,QueueSearch,RaceMode,Room,Snapshot} from "./rooms";
import type {MessageKey} from "../../public/volta-rapida/i18n";

import type {StatisticsReport} from "./statisticsTypes";

async function guestTicket(){
  const issue=async()=>{
    const response=await fetch("/api/overdrive/profile",{method:"POST",headers:{"X-Overdrive-Profile":"1"},
      cache:"no-store",signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw new Error("Profile unavailable");
    return (await response.json()).ticket as string;
  };
  // Serialize first visits from simultaneous tabs so they share the issued cookie.
  return navigator.locks?navigator.locks.request("overdrive.guest",issue):issue();
}

const sessionKey="overdrive.lobby.v1";
const errors=new Set<MessageKey>(["profileBusy","invalidRoomRequest","tryLater","roomFull","roomNotFound","invalidRoomPassword","roomAlreadyRacing","waitingDrivers","queueLoadFailed"]);
const clock=()=>performance.timeOrigin+performance.now();
type Callbacks={match:(match:Match)=>void;snapshot:(state:Snapshot)=>void;relay:(type:string,payload:unknown)=>void;returned:(id:string)=>void;left:()=>void;queueEnded:(mode:RaceMode,reason:string)=>void};

export function useRaceService(url:string,enabled:boolean,callbacks:Callbacks){
  const socket=useRef<WebSocket|null>(null);
  const handlers=useRef(callbacks);
  useEffect(()=>{handlers.current=callbacks;},[callbacks]);
  const [network,setNetwork]=useState<"connecting"|"connected"|"lost">("connecting");
  const [search,setSearch]=useState<QueueSearch|null>(null);
  const [room,setRoom]=useState<Room|null>(null);
  const [rooms,setRooms]=useState<PublicRoom[]>([]);
  const [error,setError]=useState<MessageKey|"">("");
  const [statistics,setStatistics]=useState<StatisticsReport|null>(null);
  const [pending,setPending]=useState(false);
  const [clockOffset,setClockOffset]=useState<number|null>(null);
  const [hasSession,setHasSession]=useState(false);
  const session=useRef("");
  const send=useCallback((type:string,payload?:unknown)=>{
    const peer=socket.current;
    if(peer?.readyState!==WebSocket.OPEN || peer.bufferedAmount>16384)return false;
    peer.send(JSON.stringify({type,payload}));
    return true;
  },[]);
  useEffect(()=>{
    if(!url)return;
    try{
      const saved=JSON.parse(sessionStorage.getItem(sessionKey)??"null");
      if(saved?.url===url){session.current=saved.token;setHasSession(true);}
    }catch{}
  },[url]);
  const keepConnected=enabled || hasSession;
  useEffect(()=>{
    if(!url || !keepConnected)return;
    let running=true,reconnect=0,ping=0,timeout=0,delay=250;
    function saveToken(token:string){
      session.current=token;
      setHasSession(Boolean(token));
      try{
        if(token)sessionStorage.setItem(sessionKey,JSON.stringify({url,token}));
        else sessionStorage.removeItem(sessionKey);
      }catch{}
    }
    function retry(){
      reconnect=window.setTimeout(connect,delay);
      delay=Math.min(2000,delay*2);
    }
    async function connect(){
      setNetwork("connecting");
      let ticket;
      try{ticket=await guestTicket();}catch{
        if(running){setNetwork("lost");retry();}
        return;
      }
      if(!running)return;
      const peer=new WebSocket(url);
      socket.current=peer;
      let best=Infinity,lastClock=0;
      const pingServer=()=>send("ping",{sent:clock()});
      timeout=window.setTimeout(()=>peer.close(),5000);
      peer.onopen=()=>send("identify",{ticket});
      peer.onmessage=({data})=>{
        if(!running || socket.current!==peer)return;
        const {type,payload}=JSON.parse(data);
        if(type==="identified"){
          clearTimeout(timeout);delay=250;setNetwork("connected");
          if(session.current)send("resume",{token:session.current});
          send("directory");pingServer();
          ping=window.setInterval(pingServer,3500);
        }else if(type==="statistics")setStatistics(payload);
        else if(type==="pong"){
          const local=clock(),rtt=local-payload.sent;
          if(rtt<best || local-lastClock>15000){
            best=rtt;lastClock=local;setClockOffset(payload.serverTime-(local+payload.sent)/2);
          }
        }else if(type==="session"){saveToken(payload.token);setPending(false);}
        else if(type==="room"){setSearch(null);setRoom(payload);}
        else if(type==="queue-search"){setPending(false);setSearch(payload);}
        else if(type==="queue-ended"){
          saveToken("");setSearch(null);setRoom(null);setPending(false);handlers.current.queueEnded(payload.mode,payload.reason);
        }
        else if(type==="directory")setRooms(payload);
        else if(type==="match")handlers.current.match(payload);
        else if(type==="snapshot")handlers.current.snapshot(payload);
        else if(type==="returned")handlers.current.returned(payload.raceId);
        else if(type==="lap-replay")handlers.current.relay(type,payload);
        else if(type==="left" || type==="expired"){
          saveToken("");setRoom(null);setPending(false);handlers.current.left();
          if(type==="expired")setError("roomNotFound");
        }else if(type==="error"){
          setPending(false);setError(errors.has(payload.key)?payload.key:"tryLater");
        }
      };
      peer.onclose=({code})=>{
        clearTimeout(timeout);clearInterval(ping);
        if(!running)return;
        setNetwork("lost");setPending(false);setSearch(null);
        if(code===4001){
          saveToken("");setRoom(null);handlers.current.left();
        }
        retry();
      };
    }
    connect();
    return ()=>{
      running=false;clearTimeout(timeout);clearTimeout(reconnect);clearInterval(ping);
      socket.current?.close();socket.current=null;
    };
  },[keepConnected,url,send]);
  function enter(type:"create"|"join"|"queue-enter",payload:unknown){
    setError("");
    if(send(type,payload))setPending(true);
    else setError("connectionLost");
  }
  return {room,rooms,search,statistics,network,pending,error,clockOffset,send,enter,clearError:()=>setError("")};
}
