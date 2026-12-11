import {createHash,randomBytes} from 'node:crypto';

// The first-party site keeps the long-lived guest credential in an HttpOnly
// cookie. The WebSocket only sees an expiring, single-use admission ticket.
export function profileTickets(now=Date.now){
  const pending=new Map();
  function prune(){
    for(const [ticket,entry] of pending){
      if(entry.expires>now())break;
      pending.delete(ticket);
    }
  }
  function issue(credential){
    prune();
    if(!/^[A-Za-z0-9_-]{43}$/.test(credential) || pending.size>=4096)return null;
    const profile='guest:'+createHash('sha256').update(credential).digest('hex');
    const ticket=randomBytes(32).toString('base64url');
    pending.set(ticket,{profile,expires:now()+30000});
    return ticket;
  }
  function consume(ticket){
    const entry=pending.get(ticket);
    pending.delete(ticket);
    return entry && entry.expires>now()?entry.profile:null;
  }
  return {issue,consume};
}

