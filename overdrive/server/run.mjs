import {createServer} from 'node:http';
import {WebSocketServer,WebSocket} from 'ws';
import {makeLobbies} from './lobbies.mjs';
import {fileURLToPath} from 'node:url';
import {openStatistics} from './statistics.mjs';
import {profileTickets} from './profile.mjs';
import {prepareCircuits} from './physics.mjs';

const now=()=>performance.timeOrigin+performance.now();
const defaultOrigins='http://127.0.0.1:8785,http://localhost:8785,http://127.0.0.1:3000,http://localhost:3000';
const allowed=new Set((process.env.OVERDRIVE_SITE_ORIGINS||defaultOrigins).split(',').map(s=>s.trim()).filter(Boolean));
const send=(peer,type,payload)=>{
  if(peer?.readyState!==WebSocket.OPEN)return;
  if(peer.bufferedAmount>256*1024){peer.terminate();return;}
  if(type==='snapshot' && peer.bufferedAmount>32*1024)return;
  peer.send(JSON.stringify({type,payload}));
};

prepareCircuits();
const statistics=openStatistics(process.env.OVERDRIVE_STATS_DB || fileURLToPath(new URL('../data/statistics.sqlite',import.meta.url)));
const tickets=profileTickets();
const lobby=makeLobbies({send,now,statistics});
const server=createServer((request,response)=>{
  if(request.method==='POST' && request.url==='/v1/profile-ticket'){
    const credential=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization??'')?.[1];
    const ticket=credential && tickets.issue(credential);
    response.writeHead(ticket?200:credential?429:401,{'Content-Type':'application/json','Cache-Control':'no-store'});
    response.end(JSON.stringify(ticket?{ticket}:{}));
    return;
  }
  const health=request.method==='GET'&&request.url==='/healthz';
  response.writeHead(health?200:404,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  response.end(health?'{"service":"overdrive","protocol":1}':'{}');
});
const sockets=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
server.on('upgrade',(request,socket,head)=>{
  if(request.url!=='/v1' || !allowed.has(request.headers.origin) || sockets.clients.size>=512){
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  sockets.handleUpgrade(request,socket,head,peer=>sockets.emit('connection',peer));
});
sockets.on('connection',peer=>{
  let last=now(),budget=80,admissionAt=0,alive=true;
  const connected=last;
  peer.on('pong',()=>{alive=true;});
  peer.check=()=>{
    if(!alive || (!peer.member && !peer.search && now()-connected>120000)){peer.terminate();return;}
    alive=false;peer.ping();
  };
  peer.on('error',()=>{});
  peer.on('close',()=>{peer.closed=true;lobby.disconnect(peer);});
  peer.on('message',(data,isBinary)=>{
    if(isBinary){peer.close(1003);return;}
    const time=now();
    budget=Math.min(80,budget+(time-last)*.055)-1;last=time;
    if(budget<0){peer.close(1008,'Rate limit');return;}
    let message;
    try{message=JSON.parse(data);}catch{return;}
    if(!message || typeof message.type!=='string')return;
    const {type,payload}=message;
    if(payload!==undefined && (!payload || typeof payload!=='object' || Array.isArray(payload)))return;
    if(!peer.profile){
      if(type!=='identify' || !(peer.profile=tickets.consume(payload?.ticket))){peer.close(1008);return;}
      send(peer,'identified',{});return;
    }
    if(type==='statistics'){
      if(time>=(peer.nextRead??0)){peer.nextRead=time+500;peer.report=statistics.read(peer.profile);}
      send(peer,'statistics',peer.report);
      return;
    }
    if(type==='create' || type==='join'){
      if(time<admissionAt){send(peer,'error',{key:'tryLater'});return;}
      admissionAt=time+1000;
    }
    void lobby.receive(peer,type,payload);
  });
});
const clock=setInterval(()=>lobby.advance(),1000/120);
const heartbeat=setInterval(()=>{for(const peer of sockets.clients)peer.check();},10000);
const port=Number(process.env.PORT||8787),host=process.env.OVERDRIVE_HOST||'127.0.0.1';
server.listen(port,host,()=>console.log('Overdrive race service',host+':'+server.address().port));
function stop(){
  clearInterval(clock);clearInterval(heartbeat);
  for(const peer of sockets.clients)peer.terminate();
  sockets.close();server.close(()=>statistics.close());
}
process.on('SIGTERM',stop);
process.on('SIGINT',stop);
