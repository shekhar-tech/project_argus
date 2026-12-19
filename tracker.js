// Geometry-only, short-lived face tracking. No images or biometric features are stored.
export const overlap = (a,b) => {
  const w = Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));
  const h = Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  const i=w*h;
  return Math.min(1,i/(a.w*a.h+b.w*b.h-i || 1));
};
export class Tracker {
  constructor(){this.tracks=[];this.next=1;}
  reset(){this.tracks=[];}
  update(boxes){
    const previous=this.tracks;
    const matches=boxes.map(b=>previous.map(t=>overlap(b,t.box)));
    const next=[];
    // Only retain tracks for unambiguous, one-to-one overlaps. Ambiguous tracks are discarded.
    for(let i=0;i<boxes.length;i++){
      const candidates=matches[i].map((v,j)=>({v,j})).filter(x=>x.v>=.32);
      if(candidates.length===1 && matches.filter(row=>row[candidates[0].j]>=.32).length===1){
        const t=previous[candidates[0].j];
        next.push({...t,box:boxes[i]});
      }else{
        next.push({id:this.next++,box:boxes[i],share:null});
      }
    }
    // A change in visible count may indicate occlusion or crossing; drop all associations.
    const uncertain=next.length!==previous.length || next.some(t=>!previous.some(p=>p.id===t.id));
    if(uncertain)for(const t of next)t.share=null;
    this.tracks=next;
    return next;
  }
}
