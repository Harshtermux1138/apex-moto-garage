const clampHour = (hour) => { const value=Number.isFinite(Number(hour))?Number(hour):12; return ((value%24)+24)%24; };
export function getSkyPaletteByHour(hour) {
 const h=clampHour(hour);
 if(h>=6&&h<8.5)return {sky:0xf59e0b,fog:0xd97706,sun:0xffe4b5,sunInt:1.5,isNight:false};
 if(h>=8.5&&h<17)return {sky:0x7db3e6,fog:0xb6d0e8,sun:0xfff8e7,sunInt:2,isNight:false};
 if(h>=17&&h<19.5)return {sky:0x1e1b3a,fog:0x2e254f,sun:0xffb38a,sunInt:1.15,isNight:true};
 return {sky:0x060b16,fog:0x0b1324,sun:0x93c5fd,sunInt:0.6,isNight:true};
}
export function getSunPosition(hour) {
 const h=clampHour(hour),azimuth=h/24*Math.PI*2,elevation=Math.sin((h-6)/12*Math.PI);
 return {x:Math.cos(azimuth)*120,y:Math.max(18,38+elevation*125),z:Math.sin(azimuth)*120};
}
export function shouldUseHeadlights({manual=true,map="winter",isNight=false,isRaining=false}={}) {
 return !!manual&&(map==="city"||!!isNight||!!isRaining);
}
