export function raceOrigin(){
  const configured=process.env.OVERDRIVE_RACE_ORIGIN?.trim();
  const origin=URL.parse(configured || (process.env.NODE_ENV==="development"?"http://127.0.0.1:8787":""));
  const local=origin?.protocol==="http:" && ["127.0.0.1","localhost"].includes(origin.hostname);
  if(!origin || origin.username || origin.password || origin.pathname!=="/" || origin.search || origin.hash || (!local && origin.protocol!=="https:"))return "";
  return origin.origin;
}

