// Each queue has an independent policy. A ranked queue can supply its own
// eligibility and selection without changing the race or session service.
const groupSize=4;
const fifo=entries=>entries.slice(0,groupSize);
const policies=new Map([
  ['single',{select:fifo}],
  ['grandPrix',{select:fifo}],
]);
export const queueMode=mode=>policies.has(mode);

export function makeQueues({send,now,canMatch,form}){
  const waiting=new Map([...policies.keys()].map(mode=>[mode,new Map()]));
  function publish(mode){
    const queue=waiting.get(mode);
    const count=Math.min(queue.size,groupSize);
    for(const [peer,entry] of queue)send(peer,'queue-search',{mode,since:entry.since,count});
  }
  function enqueue(peer,mode,profile){
    if(peer.search)return;
    const entry={peer,mode,profile,since:now()};
    waiting.get(mode).set(peer,entry);
    peer.search=entry;
    publish(mode);
    match();
  }
  function cancel(peer,notify=true){
    if(!peer.search)return;
    const {mode}=peer.search;
    waiting.get(mode).delete(peer);
    peer.search=null;
    if(notify)send(peer,'queue-ended',{mode,reason:'cancelled'});
    publish(mode);
  }
  function match(){
    for(const [mode,queue] of waiting){
      while(queue.size>=groupSize && canMatch()){
        const group=policies.get(mode).select([...queue.values()]);
        if(group.length!==groupSize)break;
        for(const {peer} of group){queue.delete(peer);peer.search=null;}
        form(mode,group);
        publish(mode);
      }
    }
  }
  function hasProfile(profile){
    for(const queue of waiting.values())for(const peer of queue.keys())if(peer.profile===profile)return true;
    return false;
  }
  return {enqueue,cancel,match,hasProfile};
}
