/* Standings derive from completed, server-validated race results. */
const pointsByPlace=Object.freeze([25,18,15,12,10,8,6,4]);
const grandPrixPoints=Object.freeze([10,8,6,5,4,3,2,1]);

function scoreChampionship(field,stages,points=grandPrixPoints) {
  const places=Math.max(field.length,points.length);
  const byDriver=new Map(field.map(({pid,name})=>[pid,{
    pid,name,total:0,finishes:Array(places).fill(0),completed:0,microseconds:0,
  }]));
  const rounds=stages.map(stage=>stage.map(result=>{
    const driver=byDriver.get(result.pid);
    const finished=Number.isFinite(result.time);
    const earned=finished?(points[result.place-1]??0):0;
    driver.name=result.name;
    if(finished){
      driver.total+=earned;
      driver.completed++;
      driver.finishes[result.place-1]++;
      driver.microseconds+=Math.round(result.time*1e6);
    }
    return {...result,points:earned};
  }));
  function compare(a,b){
    if(a.total!==b.total)return b.total-a.total;
    for(let i=0;i<places;i++){
      if(a.finishes[i]!==b.finishes[i])return b.finishes[i]-a.finishes[i];
    }
    if(stages.length && a.completed===stages.length && b.completed===stages.length)
      return a.microseconds-b.microseconds;
    return 0;
  }
  const ordered=[...byDriver.values()].sort(compare);
  let place=1;
  const standings=ordered.map((driver,i)=>{
    if(i && compare(driver,ordered[i-1])!==0)place=i+1;
    return {pid:driver.pid,name:driver.name,place,points:driver.total,completed:driver.completed};
  });
  return {rounds,standings};
}

if(typeof module!=='undefined') module.exports={pointsByPlace,grandPrixPoints,scoreChampionship};
