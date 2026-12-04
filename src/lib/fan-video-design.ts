// Shared by the browser and the native encoder; coordinates are in 1080 x 1920 pixels.
export const FAN_DESIGN = {width:1080,height:1920,duration:30,portrait:{x:60,y:250,w:960,h:1008},wave:{x:90,y:1770,w:900,h:84},pulseSeconds:4,pulseDepth:0.25} as const;
export const FAN_TRACKS = [
 {id:"T1",title:"A NOVA WAVE",file:"Phantom, Bruno The Goat, Alemão Wav & Elton Penicela - A Nova Wave.mp3"},
 {id:"T2",title:"PHANTOM MODE",file:"PHANTOM Mode 2 - The Final Movie W_ INF8M8US, HEYYG, KINGSTON SIRIRO.mp3"},
 {id:"T3",title:"FASHIION D'PHANTOM",file:"(Unmastered) PHANTOM, Kingston Siriro, Elton Penicela - Fashion de Phantom.mp3"},
] as const;
export function fanVideoFilter(duration=FAN_DESIGN.duration){
 const {width,height,portrait:p,wave:w,pulseSeconds,pulseDepth}=FAN_DESIGN;
 return [
  "[0:v]scale="+width+":"+height+":flags=fast_bilinear,setsar=1,split[base][portrait]",
  "[portrait]crop="+p.w+":"+p.h+":"+p.x+":"+p.y+",eq=brightness='-"+pulseDepth+"*(0.5-0.5*cos(2*PI*t/"+pulseSeconds+"))':eval=frame[lit]",
  "[base][lit]overlay="+p.x+":"+p.y+":shortest=1[card]",
  "[1:a]atrim=start=0:duration="+duration+",asetpts=PTS-STARTPTS,asplit=2[sound][signal]",
  "[signal]showwaves=s="+w.w+"x"+w.h+":mode=cline:rate=30:colors=0xffb500[waves]",
  "[card][waves]overlay="+w.x+":"+w.y+":shortest=1[outv]",
 ].join(";");
}
