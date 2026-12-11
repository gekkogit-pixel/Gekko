import {randomBytes} from "node:crypto";
import {NextRequest, NextResponse} from "next/server";
import {raceOrigin} from "../../../volta-rapida/raceOrigin";

export async function POST(request:NextRequest){
  const origin=raceOrigin();
  const headers={"Cache-Control":"private, no-store"};
  if(request.headers.get("X-Overdrive-Profile")!=="1" || request.headers.get("sec-fetch-site")==="cross-site")
    return new Response(null,{status:403,headers});
  if(!origin)return new Response(null,{status:503,headers});
  const secure=process.env.NODE_ENV==="production" || request.nextUrl.protocol==="https:";
  const name=secure?"__Host-overdrive-driver":"overdrive-driver";
  const saved=request.cookies.get(name)?.value;
  const credential=saved && /^[A-Za-z0-9_-]{43}$/.test(saved)?saved:randomBytes(32).toString("base64url");
  try{
    const result=await fetch(origin+"/v1/profile-ticket",{method:"POST",cache:"no-store",redirect:"error",
      headers:{Authorization:"Bearer "+credential},signal:AbortSignal.timeout(5000)});
    if(!result.ok)return new Response(null,{status:503,headers});
    const {ticket}=await result.json();
    if(typeof ticket!=="string")return new Response(null,{status:503,headers});
    const response=NextResponse.json({ticket},{headers});
    response.cookies.set(name,credential,{httpOnly:true,secure,sameSite:"lax",path:"/",maxAge:60*60*24*365});
    return response;
  }catch{return new Response(null,{status:503,headers});}
}

