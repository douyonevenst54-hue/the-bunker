// Position in Y-up product space, front towards +Z. A single geometry per product.
// The inventory PNGs are orthographic renders of these same meshes.
type Point = [number, number, number];
type Ring = [height: number, radius: number, x?: number, z?: number];
export const products = ["sealed-water","water-jug","milk-jug","soda","paint-pail","plain-bleach",
  "scented-bleach","dropper","pot","paper-filter","fountain","balloons","bleach-kit",
  "cooler","power-bank","kettle-grill","whistle","gauze","bandage","medicine-list","first-aid","fan"] as const;
export type Product = typeof products[number];
export function productFor(icon: string): Product | undefined {
  return products.find(p => icon === "/supplies/" + p + ".png");
}

export function buildProduct(name: Product) {
  const xyz: number[] = [], colors: string[] = [];
  const white = "#f7f8f4", blue = "#1350a6", red = "#e53b36", steel = "#9eafbe", ink = "#24344a";
  function tri(a: Point, b: Point, c: Point, color: string) {
    xyz.push(...a,...b,...c);
    colors.push(color);
  }
  // Connect rings, including open interiors and ridges. Repeat the rim to give paper a lip.
  function spin(color: string, profile: Ring[], n=24, flutes=0, depth=1) {
    let prev: Point[] = [];
    for (const [y,r,x=0,z=0] of profile) {
      const row: Point[] = [];
      for (let i=0;i<n;i++) {
        const a = 2*Math.PI*i/n, d = r*(i%2 ? 1-flutes : 1);
        row.push([x+d*Math.sin(a),y,z+d*Math.cos(a)*depth]);
      }
      if (prev.length) for (let i=0;i<n;i++) {
        const j = (i+1)%n;
        if (prev[i][0]!==prev[j][0] || prev[i][2]!==prev[j][2]) tri(prev[i],prev[j],row[i],color);
        if (row[i][0]!==row[j][0] || row[i][2]!==row[j][2]) tri(row[i],prev[j],row[j],color);
      }
      prev=row;
    }
  }
  function cyl(c:string,y:number,h:number,r:number,x=0,z=0,n=24) {
    spin(c,[[y,0,x,z],[y,r,x,z],[y+h,r,x,z],[y+h,0,x,z]],n);
  }
  function ball(c:string,x:number,y:number,z:number,r:number,h=r,d=r) {
    spin(c,Array.from({length:11},(_,i):Ring => [y-h*Math.cos(Math.PI*i/10),i===10?0:r*Math.sin(Math.PI*i/10),x,z]),16,0,d/r);
  }
  function grip(x:number,y:number,w:number,h:number,r:number,c:string) {
    const bar:Ring[]=[[y,0,x],[y,r,x],[y+h,r,x],[y+h,0,x]];
    spin(c,bar,12);
    for(const v of [y,y+h]){
      ball(c,x,v,0,r);
      // Horizontal grip rail, cross section perpendicular to X.
      for (let i=0;i<12;i++){
        const p=(k:number,t:number):Point=>[t,v+r*Math.sin(k*Math.PI/6),r*Math.cos(k*Math.PI/6)];
        tri(p(i,x),p(i+1,x),p(i,x-w),c);
        tri(p(i,x-w),p(i+1,x),p(i+1,x-w),c);
      }
    }
  }
  function dropper(x:number,y:number,z:number,k:number) {
    const tube=(c:string,rs:number[][])=>spin(c,rs.map(([a,b]):Ring=>[y+k*a,k*b,x,z]),16);
    tube("#b3e2fa",[[0,0],[.07,.022],[.15,.051],[.63,.051],[.63,0]]);
    tube("#1b8dcc",[[.15,.052],[.32,.052],[.32,0]]);
    for(let i=0;i<3;i++)tube(ink,[[.39+i*.065,.053],[.405+i*.065,.053]]);
    tube(ink,[[.59,0],[.59,.098],[.66,.098],[.66,0]]);
    tube(red,[[.66,.065],[.72,.09],[.91,.09],[.96,.07],[.99,.04],[1,0]]);
  }
  function bleach(scent:boolean) {
    const band=scent?"#872e91":blue, cap=scent?"#ca4389":"#1657ad";
    spin(white,[[0,0],[0,.261],[.035,.29],[.51,.29],[.57,.265],[.63,.188,-.07],[.76,.085,-.125],[.82,.085,-.125],[.82,0,-.125]]);
    grip(.273,.49,.319,.252,.036,white);
    spin(cap,[[.79,0,-.125],[.79,.108,-.125],[.92,.108,-.125],[.92,0,-.125]],40,.035);
    cyl(band,.115,.345,.293);
    cyl(scent?"#eda0ca":"#52d4e6",.116,.038,.295);
    for(const side of [-1,1]){
      const z=side*.30;
      if(scent) {
        for(let j=0;j<5;j++)ball(white,.081*Math.sin(j*1.257),.305+.081*Math.cos(j*1.257),z,.056,.057,.012);
        ball("#ffbf3b",0,.305,z+side*.013,.05,.05,.012);
      } else {
        // Cleaning sparkle. Avoid a drinking-water symbol on chemical products.
        for(const [x,y,size] of [[-.022,.297,.117],[.085,.391,.041]]){
          const edge=(i:number):Point=>[x+size*(i%2 ? .3 : 1)*Math.cos(i*Math.PI/4),y+size*(i%2 ? .3 : 1)*Math.sin(i*Math.PI/4),z];
          for(let i=0;i<8;i++)tri([x,y,z+side*.013],edge(i),edge(i+1),white);
        }
      }
    }
  }
  function box(color:string,x:number,y:number,z:number,w:number,h:number,d:number) {
    const corners = Array.from({length:8},(_,i):Point=>[
      x+(i&1?w:-w)/2,y+(i&2?h:-h)/2,z+(i&4?d:-d)/2
    ]);
    for (const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]) {
      tri(corners[a],corners[b],corners[c],color);
      tri(corners[a],corners[c],corners[d],color);
    }
  }
  switch(name) {
    case "cooler":
      box("#1274bb",0,.295,0,.9,.52,.54);
      box(white,0,.61,0,.96,.13,.59);
      box(ink,0,.526,.305,.14,.17,.035);
      box(steel,0,.53,.33,.088,.046,.016);
      for(const x of [-.468,.468])box(ink,x,.44,0,.052,.083,.32);
      for(const x of [-.25,.25]){
        box("#62e3fa",x,.73,0,.32,.11,.4);
        box("#1aaad9",x,.733,.201,.17,.056,.015);
      }break;
    case "power-bank":
      box(ink,0,.45,0,.585,.90,.185);
      box("#405064",0,.452,.094,.556,.862,.015);
      for (let i=0;i<4;i++)ball("#76efcf",-.18+i*.119,.77,.11,.029,.029,.01);
      for (const x of [-.145,.145]){
        box(steel,x,.903,0,.16,.018,.077);
        box("#121921",x,.915,0,.13,.01,.05);
      }
      tri([.076,.64,.11],[-.124,.38,.11],[.009,.38,.11],"#ffc44e");
      tri([-.076,.19,.11],[.124,.459,.11],[-.009,.459,.11],"#ffc44e");
      break;
    case "kettle-grill":
      for(const x of [-.216,.216]){
        cyl(steel,.063,.465,.02,x);
        ball(ink,x,.081,0,.078,.078,.045);
      }
      spin("#323b46",[[.36,0],[.38,.144],[.45,.252],[.56,.35],[.68,.386],[.68,.352],[.50,.21],[.405,0]]);
      cyl(steel,.673,.034,.393);
      cyl(ink,.707,.009,.355);
      for(let i=-4;i<=4;i++){
        const x=i*.073;
        box(steel,x,.722,0,.025,.016,2*Math.sqrt(.35*.35-x*x));
      }
      for(const x of [-.412,.412])box("#e5832d",x,.632,0,.18,.045,.098);
      break;
    case "whistle":
      ball("#fa7916",-.154,.38,0,.29,.277,.181);
      box("#fa7916",.19,.473,0,.57,.205,.29);
      box(ink,.057,.578,0,.117,.01,.22);
      box(ink,.478,.478,0,.01,.09,.212);
      ball("#e9600c",-.154,.38,.14,.191,.191,.05);
      ball(steel,-.445,.412,0,.072,.07,.044);
      break;
    case "gauze":
      for(let i=0;i<4;i++)box(i%2?white:"#c9dfe5",-.127,.059+i*.073,-.04,.69,.069,.55);
      for(let i=0;i<10;i++){
        box("#a5c6d3",-.424+i*.064,.317,-.04,.009,.003,.52);
        box("#a5c6d3",-.13,.317,-.285+i*.053,.66,.003,.009);
      }
      spin("#e8d8bd",[[.318,.117,.085],[.318,.24,.085],[.565,.24,.085],[.565,.117,.085],[.318,.117,.085]]);
      spin(white,[[.565,.235,.085],[.568,.13,.085]]);
      box("#ecdcc1",.344,.447,.161,.29,.235,.012);
      break;
    case "bandage":
      box("#dfac7f",0,.366,0,.76,.305,.044);
      for(const x of [-.38,.38])ball("#dfac7f",x,.366,0,.151,.152,.022);
      box("#fff0ce",0,.366,0,.31,.257,.065);
      for(const side of [-1,1])for(const x of [.218,.302,.386])for(const y of [.31,.414])
        ball("#88583b",x*side,y,.022,.018,.018,.004);
      break;
    case "medicine-list":
      box("#f5f0db",.117,.46,-.15,.61,.89,.055);
      box(blue,.106,.808,-.118,.405,.059,.017);
      for(let i=0;i<5;i++)box(steel,.118,.689-i*.12,-.118,.486,.028,.017);
      cyl("#af551c",.02,.54,.223,-.218,.138);
      cyl(white,.099,.348,.228,-.218,.138);
      cyl("#fc8f20",.466,.073,.228,-.218,.138);
      cyl(white,.544,.126,.247,-.218,.138);
      for(let i=0;i<3;i++)box(blue,-.218,.35-i*.074,.368,.236,.03,.014);
      break;
    case "first-aid":
      box("#007b68",0,.341,0,.94,.621,.386);
      box(white,0,.341,.197,.356,.105,.018);
      box(white,0,.341,.198,.105,.356,.019);
      for(const x of [-.185,.185])box(ink,x,.716,0,.061,.173,.09);
      box(ink,0,.805,0,.43,.05,.09);
      for(const x of [-.306,.306])box(steel,x,.627,.15,.106,.107,.11);
      break;
    case "fan":
      cyl("#29899a",0,.061,.28);
      cyl(steel,.061,.43,.042);
      for(let i=0;i<5;i++){
        const a=2*Math.PI*i/5;
        ball("#69d5e1",Math.cos(a)*.189,.59+Math.sin(a)*.189,0,.119,.118,.038);
      }
      ball(ink,0,.59,.045,.091);
      for(let i=0;i<32;i++){
        const a=2*Math.PI*i/32;
        const rim=(theta:number,r:number,z:number):Point=>[r*Math.cos(theta),.59+r*Math.sin(theta),z];
        const b=a+Math.PI/16;
        for(const [r,z,R,Z] of [[.327,.02,.372,.02],[.372,.02,.372,.07],[.372,.07,.327,.07],[.327,.07,.327,.02]]){
          tri(rim(a,r,z),rim(b,r,z),rim(b,R,Z),steel);
          tri(rim(a,r,z),rim(b,R,Z),rim(a,R,Z),steel);
        }
      }
      for(let i=0;i<8;i++){
        const a=Math.PI*i/4;
        tri([0,.59,.147],[.35*Math.cos(a),.59+.35*Math.sin(a),.048],[.35*Math.cos(a+.062),.59+.35*Math.sin(a+.062),.048],steel);
      }break;

    case "plain-bleach": case "scented-bleach": case "bleach-kit":
      bleach(name==="scented-bleach");
      if(name==="bleach-kit")dropper(.408,0,.21,.715);
      break;
    case "paper-filter":
      // Open, pleated basket with a visible paper floor, no funnel stem.
      spin("#fff4da",[[.012,0],[.012,.32],[.04,.356],[.47,.55],[.475,.535],[.055,.337],[.035,.30],[.035,0]],40,.128);
      spin("#dcc098",[[0,0],[0,.31],[.015,.323]],40,.08);
      break;
    case "sealed-water": case "soda": {
      const soda=name==="soda", r=soda ? .21 : .166;
      spin(soda?"#b0dfc3":"#8cd5f3",[[0,0],[0,r*.83],[.04,r],[.17,r],[.23,r*.92],[.64,r*.95],[.71,r],[.79,r*.85],[.87,.069],[.915,.069],[.915,0]]);
      for(const h of [.075,.135,.57,.617])cyl(soda?"#92c4ab":"#5bafd8",h,.024,r);
      cyl(soda?"#27824d":blue,.285,.235,r);
      cyl(white,.307,.024,r+.002);
      cyl(soda?red:blue,.901,.091,.086);break;
    }
    case "milk-jug": case "water-jug": {
      const milk=name==="milk-jug", c=milk?white:"#4da5d2";
      spin(c,[[0,0],[0,.29],[.052,.33],[.56,.33],[.625,.29],[.77,.107,-.11],[.8,.107,-.11],[.8,0,-.11]],milk?8:20);
      grip(.31,.535,.29,.22,.037,c);
      cyl(milk?red:blue,.79,.082,.123,-.11);
      if(milk){
        cyl("#d1513c",.20,.19,.333,0,0,8);
        for(const x of [-.065,.065])ball(ink,x,.345,.32,.037,.024,.018);
        ball(white,0,.302,.335,.066,.068,.022);
        ball("#edaaa3",0,.268,.356,.055,.03,.014);
        for(const x of [-.026,.026])ball(ink,x,.32,.356,.008);
      }
      else for(const h of [.09,.18,.45,.54])cyl(blue,h,.038,.342);
      break;
    }
    case "dropper":dropper(0,0,0,1);break;
    case "paint-pail":
      spin("#c0c9cc",[[0,0],[0,.31],[.615,.38],[.615,.35],[.04,.28],[.04,0]]);
      cyl("#e99725",.20,.24,.36);
      spin("#167f90",[[.55,.38],[.625,.388],[.625,.344],[.55,.344]]);
      for(const [x,h] of [[-.14,.13],[.02,.23],[.15,.085]])ball("#167f90",x,.56-h/2,.36-x*x*1.4,.036,h/2+.02,.021);
      break;
    case "pot":
      spin(steel,[[0,0],[0,.32],[.045,.37],[.43,.37],[.44,.345],[.04,.32],[.04,0]]);
      for(const x of [-.43,.43])ball(ink,x,.33,0,.135,.042,.073);
      spin("#dce4e8",[[.421,.39],[.45,.39],[.523,.14],[.525,0]]);
      cyl(ink,.522,.075,.08);break;
    case "fountain":
      cyl(steel,0,.08,.33);cyl(steel,.08,.78,.075);
      for(const [h,r] of [[.21,.454],[.58,.26]]){
        spin("#bac7cc",[[h,.07],[h+.12,r],[h+.16,r],[h+.16,r-.02],[h+.06,.06]]);
        cyl("#2db1e4",h+.13,.015,r-.025);
      }
      ball("#45c2f6",0,.85,0,.095);break;
    case "balloons":
      for(const [i,c] of [red,"#25b4d8","#eaa820"].entries()){
        const x=(i-1)*.23,y=i===1 ? .45 : .26,z=i===1?-.16:.11;
        ball(c,x,y,z,.225,.255);
        spin(c,[[y+.24,.022,x,z],[y+.309,.057,x,z],[y+.309,0,x,z]],10);
      }break;
  }
  return { xyz, colors };
}
