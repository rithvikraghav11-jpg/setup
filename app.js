'use strict';
const M=ParkingModel,$=id=>document.getElementById(id);
let bays=M.initial(), selected='A03', events=[], moving=null, guide=false, guideToken=0, toastTimer, frame=0;
let yaw=-0.32,pitch=.64,zoom=1,W=800,H=440,scale=1,cx=0,cy=0,faces=[],hit=[],drag=null,dirty=true;
const canvas=$('canvas'),ctx=canvas.getContext('2d');
const get=id=>bays.find(s=>s.id===id), current=()=>get(selected), own=()=>bays.find(s=>s.owner&&s.reserved), pad=n=>String(n).padStart(2,'0');
function msg(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2400)}
function log(title,detail,color='normal'){events.unshift({title,detail,color,time:new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})});events=events.slice(0,24);renderLog()}
function renderLog(){const el=$('eventList');el.replaceChildren();if(!events.length){el.textContent='No events yet.';return}events.forEach(e=>{const item=document.createElement('div');item.className='event';const dot=document.createElement('i');dot.className='dot';dot.style.background=M.colors[e.color]||M.colors.normal;const mid=document.createElement('div'),b=document.createElement('b'),sm=document.createElement('small'),time=document.createElement('time');b.textContent=e.title;sm.textContent=e.detail;time.textContent=e.time;mid.append(b,sm);item.append(dot,mid,time);el.append(item)})}
function button(t,fn,cls='primary',disabled=false){const b=document.createElement('button');b.textContent=t;b.className=cls;b.disabled=disabled;b.onclick=fn;return b}
function selectBay(id){if(!get(id)||moving||guide)return;selected=id;update()}
function update(){
 const c=M.counts(bays),s=current(),a=own(),blocked=!!moving||guide;
 $('total').textContent=c.total;$('normalCount').textContent=c.normal;$('premiumCount').textContent=c.premium;$('reservedCount').textContent=c.reserved;$('occupiedCount').textContent=c.occupied;
 $('displayNormal').textContent=pad(c.normal);$('displayPremium').textContent=pad(c.premium);$('displayHeld').textContent=c.reserved+' reserved & empty'+(c.offline?' · '+c.offline+' offline':'');
 $('phoneNormal').textContent=c.normal+' free';$('phonePremium').textContent=c.premium+' bookable';
 $('selectedName').textContent=s.id+' · '+(s.type==='normal'?'Normal':'Premium');$('selectedStatus').textContent=M.label(s);$('selectedStatus').style.background=M.colors[M.status(s)]+'28';$('selectedStatus').style.color='#243b3f';
 const list=$('baySelect');list.replaceChildren();bays.forEach(q=>{const o=document.createElement('option');o.value=q.id;o.textContent=q.id+' — '+M.label(q);list.append(o)});list.value=s.id;list.disabled=blocked;
 const actions=$('actionButtons');actions.replaceChildren();let hint='';
 if(s.offline){actions.append(button('Restore sensor',()=>toggleFault(s), 'secondary',blocked));hint='Offline bays are excluded from available counts.'}
 else if(s.occupied){actions.append(button('Remove car / exit',()=>drive(s,false,false),'primary',blocked));if(s.reserved)actions.append(button('Leave temporarily',()=>drive(s,false,true),'secondary',blocked));hint='Removing the car closes the booking unless you choose a temporary exit.'}
 else if(s.reserved){actions.append(button('Park reserved car',()=>drive(s,true),'primary',blocked),button('Cancel reservation',()=>cancelBooking(s),'secondary',blocked));hint='Empty but protected from other drivers.'}
 else if(s.type==='normal'){actions.append(button('Park car',()=>drive(s,true),'primary',blocked));hint='Walk-in parking is immediately available.'}
 else {actions.append(button('Book using phone',()=>{if(own()){msg('Finish or cancel your current reservation first.');return}$('premiumSelect').value=s.id;bookSlot(s);$('phone-panel').scrollIntoView({behavior:'smooth',block:'nearest'})},'primary',blocked||!!a));hint='Reserve this premium bay before parking.'}
 if(!s.occupied&&!s.reserved&&!s.offline)actions.append(button('Simulate sensor fault',()=>toggleFault(s),'secondary',blocked));
 $('actionHint').textContent=hint;
 const premium=$('premiumSelect'),prev=premium.value;premium.replaceChildren();const avail=bays.filter(q=>M.status(q)==='premium');avail.forEach(q=>{let o=document.createElement('option');o.value=q.id;o.textContent=q.id+' · Available';premium.append(o)});if(!avail.length){let o=document.createElement('option');o.value='';o.textContent='No premium bays available';premium.append(o)}else if(avail.some(q=>q.id===selected))premium.value=selected;else if(avail.some(q=>q.id===prev))premium.value=prev;
 premium.disabled=blocked||!!a||!avail.length;$('book').disabled=blocked||!!a||!avail.length;$('normalPark').disabled=blocked||c.normal===0;
 const box=$('phoneBooking');box.replaceChildren();box.classList.toggle('visible',!!a);
 if(a){const b=document.createElement('b');b.textContent=a.occupied?'● Checked in — '+a.id:'✓ Reservation confirmed — '+a.id;const p=document.createElement('p');p.textContent=a.occupied?'Your car is parked. Sensor and app are synced.':'Your space is held. Yellow light means reserved.';box.append(b,p);if(a.occupied){box.append(button('Exit & finish booking',()=>drive(a,false,false),'primary',blocked),button('Temporary exit',()=>drive(a,false,true),'secondary',blocked))}else box.append(button('Simulate my arrival',()=>drive(a,true),'primary',blocked),button('Cancel booking',()=>cancelBooking(a),'secondary',blocked))}
 $('busy').hidden=!moving;$('walkthrough').disabled=blocked;$('walkthrough').textContent=guide?'Demonstration playing…':'Play guided demonstration';dirty=true;
}
function bookSlot(s,internal=false){if((moving||guide)&&!internal)return false;if(own()){msg('You already have an active booking.');return false}if(!M.book(s)){msg('This bay is no longer bookable.');return false}selected=s.id;log(s.id+' reserved','Booking → server → yellow LED. Physical sensor remains vacant.','reserved');update();if(!internal)msg(s.id+' reserved — yellow LED is on');return true}
function cancelBooking(s){if(moving||guide)return;if(M.cancel(s)){log(s.id+' reservation cancelled','The bay is physically empty and bookable again.','premium');msg(s.id+' is available again');update()}}
function toggleFault(s){if(moving||guide)return;s.offline=!s.offline;log(s.id+(s.offline?' sensor offline':' sensor restored'),s.offline?'Availability is unknown. Grey indicator; excluded from vacancy counts.':'Sensor status confirmed. Availability recovered.',M.status(s));update()}
function drive(s,arriving,keep=false,internal=false){
 if((moving||guide)&&!internal)return Promise.resolve(false);
 if(arriving&&(s.occupied||s.offline||(s.type==='premium'&&!s.reserved)))return Promise.resolve(false);
 if(!arriving&&(!s.occupied||s.offline))return Promise.resolve(false);
 selected=s.id;const start=performance.now(), lane=0,entranceX=17.7, z=s.z;const path=arriving?[[entranceX,lane],[s.x,lane],[s.x,z]]:[[s.x,z],[s.x,lane],[entranceX,lane]];
 return new Promise(resolve=>{moving={s,arriving,keep,start,duration:1750,path,resolve,cleared:false};update()})
}
function finishMove(m){if(m.arriving){M.arrive(m.s);log(m.s.id+' vehicle detected','Sensor confirms occupancy → red LED → app & entrance counts updated.','occupied')}else if(!m.cleared){M.depart(m.s,m.keep);log(m.s.id+' car departed',m.keep?'Active reservation held → yellow LED.':'Bay released → '+(m.s.type==='normal'?'green':'blue')+' LED. All displays synced.',M.status(m.s))}moving=null;update();m.resolve(true)}
$('baySelect').onchange=e=>selectBay(e.target.value);
$('book').onclick=()=>{const s=get($('premiumSelect').value);if(s)bookSlot(s)};
$('normalPark').onclick=()=>{const s=bays.find(s=>M.status(s)==='normal');if(s){selectBay(s.id);msg(s.id+' selected. Press Park car to simulate arrival.');$('selectedName').scrollIntoView({block:'nearest',behavior:'smooth'})}};
$('clearEvents').onclick=()=>{events=[];renderLog()};
$('reset').onclick=()=>reset();
function reset(silent=false){guideToken++;guide=false;if(moving){moving.resolve(false);moving=null}bays=M.initial();selected='A03';events=[];yaw=-.32;pitch=.64;zoom=1;$('topView').textContent='Top view';$('guideMessage').textContent='';log('System ready','16 parking sensors and all indicators connected.');update();if(!silent)msg('Simulation reset')}
$('rotateLeft').onclick=()=>{yaw-=Math.PI/8;dirty=true};$('rotateRight').onclick=()=>{yaw+=Math.PI/8;dirty=true};$('topView').onclick=()=>{pitch=pitch>1.25?.64:1.52;$('topView').textContent=pitch>1.25?'3D view':'Top view';dirty=true};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
$('walkthrough').onclick=async()=>{reset(true);const token=++guideToken;guide=true;const s=get('P02');update();const show=t=>{$('guideMessage').textContent=t;msg(t)};show('1. Premium bay P02 is empty and blue.');await sleep(850);if(token!==guideToken)return;bookSlot(s,true);show('2. Phone confirms booking. The LED becomes yellow.');await sleep(1700);if(token!==guideToken)return;show('3. Reserved car enters the parking lot.');await drive(s,true,false,true);if(token!==guideToken)return;show('4. Sensor detects the car. The LED turns red.');await sleep(1700);if(token!==guideToken)return;show('5. The car exits and the booking is completed.');await drive(s,false,false,true);if(token!==guideToken)return;show('6. P02 is bookable again. Blue light and counts are synced.');guide=false;update()};

// Software 3D renderer. The model is built in world units and projected orthographically.
function proj(p){const [x,y,z]=p,c=Math.cos(yaw),s=Math.sin(yaw),d=x*s+z*c;return {x:cx+(x*c-z*s)*scale,y:cy+(d*Math.sin(pitch)-y*Math.cos(pitch))*scale,d:d*Math.cos(pitch)+y*Math.sin(pitch)}}
function colorShade(c,f){if(!/^#[\da-f]{6}$/i.test(c))return c;return '#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*f))).toString(16).padStart(2,'0')).join('')}
function paint(points,fill,stroke=null,width=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}}
function poly(v,col,stroke=null,bias=0){const p=v.map(proj);faces.push({p,col,stroke,d:p.reduce((a,b)=>a+b.d,0)/p.length+bias})}
function ground(x1,z1,x2,z2,col,y=.01,stroke=null){paint([[x1,y,z1],[x2,y,z1],[x2,y,z2],[x1,y,z2]].map(proj),col,stroke,1)}
function worldLine(a,b,col,w=1){const p=proj(a),q=proj(b);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke()}
function mesh(v,idx,cols){idx.forEach((f,i)=>poly(f.map(n=>v[n]),cols[i]||cols[0]))}
function transform(x,y,z,ox,oy,oz,a=0){return [ox+x*Math.cos(a)-z*Math.sin(a),oy+y,oz+x*Math.sin(a)+z*Math.cos(a)]}
function box(x,y,z,w,h,l,col,a=0){const pts=[[-w/2,0,-l/2],[w/2,0,-l/2],[w/2,0,l/2],[-w/2,0,l/2],[-w/2,h,-l/2],[w/2,h,-l/2],[w/2,h,l/2],[-w/2,h,l/2]].map(p=>transform(...p,x,y,z,a));mesh(pts,[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]],[colorShade(col,.76),colorShade(col,.88),colorShade(col,.65),colorShade(col,.94),colorShade(col,1.15)])}
function cylinder(x,y,z,r,h,col,segments=10){let v=[];for(let j=0;j<2;j++)for(let i=0;i<segments;i++){let a=i/segments*Math.PI*2;v.push([x+Math.cos(a)*r,y+j*h,z+Math.sin(a)*r])}for(let i=0;i<segments;i++)poly([v[i],v[(i+1)%segments],v[(i+1)%segments+segments],v[i+segments]],colorShade(col,.75+.23*Math.sin(i/segments*Math.PI*2)));poly(v.slice(segments),colorShade(col,1.17))}
function car(x,z,a,col,sel=false){const tr=(...p)=>transform(...p,x,0,z,a);const verts=[[-.96,.33,-2.06],[.96,.33,-2.06],[.99,.33,2.05],[-.99,.33,2.05],[-.87,.91,-1.96],[.87,.91,-1.96],[.9,.91,1.91],[-.9,.91,1.91]].map(p=>tr(...p));mesh(verts,[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]],[colorShade(col,.77),colorShade(col,.9),colorShade(col,.72),colorShade(col,.84),colorShade(col,1.1)]);
 const cabin=[[-.78,.91,-1.17],[.78,.91,-1.17],[.81,.91,1.22],[-.81,.91,1.22],[-.63,1.51,-.67],[.63,1.51,-.67],[.66,1.51,.74],[-.66,1.51,.74]].map(p=>tr(...p));mesh(cabin,[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]],['#3d5260','#344754','#314652','#405764',colorShade(col,1.1)]);
 // Window pillars and bumper details.
 for(let sign of [-1,1]){const v=[[-.82,.91,.03],[-.79,.91,.15],[-.63,1.51,.15],[-.63,1.51,.03]].map(p=>tr(sign*Math.abs(p[0]),p[1],p[2]));poly(v,colorShade(col,.9));for(let l of [-1.27,1.27]){
  const p=tr(sign*1.01,.38,l);const ring=[];for(let i=0;i<14;i++){let t=i/14*Math.PI*2;ring.push(tr(sign*1.04,.38+Math.sin(t)*.37,l+Math.cos(t)*.37))}poly(ring,'#263438');const rim=[];for(let i=0;i<12;i++){let t=i/12*Math.PI*2;rim.push(tr(sign*1.05,.38+Math.sin(t)*.19,l+Math.cos(t)*.19))}poly(rim,'#a4b0b6',null,.005);
 }}
 for(let ex of [-1,1]){poly([tr(ex*.86,.55,-2.07),tr(ex*.43,.55,-2.07),tr(ex*.40,.76,-2.025),tr(ex*.85,.76,-2.025)],'#e2f3e9',null,.01);poly([tr(ex*.87,.54,2.06),tr(ex*.45,.54,2.06),tr(ex*.44,.72,2.02),tr(ex*.87,.72,2.02)],'#ff746b',null,.01)}
}
function lamp(s){const zz=s.z+(s.row?3.05:-3.05),c=M.colors[M.status(s)];box(s.x,0,zz,.52,.16,.55,'#bdc6c2');cylinder(s.x,.16,zz,.065,1.95,'#536b6c',8);box(s.x,2.1,zz,.61,.29,.48,'#263c40');box(s.x,2.24,zz,.52,.20,.41,c); const q=proj([s.x,2.47,zz]);return {q,c}}
function labelText(str,p,size,col,back=null){ctx.font='700 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';if(back){let w=ctx.measureText(str).width+12;ctx.fillStyle=back;ctx.beginPath();ctx.roundRect(p.x-w/2,p.y-size*.7,w,size*1.4,4);ctx.fill()}ctx.fillStyle=col;ctx.fillText(str,p.x,p.y)}
function fit(){const p=[[-15,0,-13],[20,0,-13],[20,0,11],[-15,0,11]].map(v=>{const [x,y,z]=v;return [x*Math.cos(yaw)-z*Math.sin(yaw),(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(pitch)]});let minX=Math.min(...p.map(v=>v[0])),maxX=Math.max(...p.map(v=>v[0])),minY=Math.min(...p.map(v=>v[1])),maxY=Math.max(...p.map(v=>v[1]));scale=Math.min((W-44)/(maxX-minX),(H-65)/(maxY-minY+3))*zoom;cx=W/2-(minX+maxX)/2*scale;cy=H/2-(minY+maxY)/2*scale+15}
function draw(t){fit();ctx.clearRect(0,0,W,H);faces=[];hit=[];
 // Raised base and curb
 const base=[[ -15,-.35,-11],[15,-.35,-11],[15,-.35,11],[-15,-.35,11]];
 for(let i=0;i<4;i++)paint([base[i],base[(i+1)%4],[base[(i+1)%4][0],0,base[(i+1)%4][2]],[base[i][0],0,base[i][2]]].map(proj),'#708986');
 ground(-15,-11,15,11,'#506466',0);
 ground(14.9,-2.55,20,2.55,'#647577',0);ground(-14.6,-10.65,14.6,-9.35,'#a9b9ad');ground(-14.6,9.4,14.6,10.65,'#a9b9ad');ground(-14.8,-9.4,-13.5,9.4,'#95a99c');ground(13.5,-9.4,14.75,-3.15,'#95a99c');ground(13.5,3.15,14.75,9.4,'#95a99c');
 // Lane and bay surfaces
 ground(-13.5,-2.55,14.75,2.55,'#647577');
 for(let i=-12;i<14;i+=3)ground(i,-.045,i+1.35,.045,'#ced5c6',.025);
 const greenish='#466a60',blueish='#435b75';
 for(const s of bays){const c=M.colors[M.status(s)];const x=s.x,z=s.z;ground(x-1.52,z-2.78,x+1.52,z+2.78,s.type==='normal'?greenish:blueish,.025);ground(x-1.52,z-2.78,x+1.52,z+2.78,c+'28',.03);paint([[x-1.52,.04,z-2.78],[x+1.52,.04,z-2.78],[x+1.52,.04,z+2.78],[x-1.52,.04,z+2.78]].map(proj),null,s.id===selected?'#fff4a5':'#e1e7dd',s.id===selected?2.6:1.2);
 if(s.id===selected)ground(x-1.48,z-2.74,x+1.48,z+2.74,'#fff6a517',.04);
 // Small painted P and slot label are readable on lane-facing edge.
 const label=proj([x,.05,z+(s.row?-2.18:2.18)]);labelText(s.id,label,Math.max(10,Math.min(15,scale*.8)),'#eef5f2');
 hit.push({s,p:[[x-1.52,0,z-2.78],[x+1.52,0,z-2.78],[x+1.52,1.45,z+2.78],[x-1.52,1.45,z+2.78]].map(proj),center:proj([x,.68,z]),d:proj([x,0,z]).d});
 if(s.occupied&&!(moving&&moving.s===s)){const sh=[[x-1.1,.05,z-2.14],[x+1.1,.05,z-2.14],[x+1.1,.05,z+2.14],[x-1.1,.05,z+2.14]].map(proj);paint(sh,'#182c3066');car(x,z,s.row?Math.PI:0,s.color)}
 }
 // Parking zones, subtle roadside markers, security gate and camera.
 for(let x of [-12,-6,0,6,12]){cylinder(x,0,-10.15,.13,1.3,'#6b6950',8);cylinder(x,1.08,-10.15,.49,.95,'#408c72',10);cylinder(x,1.8,-10.15,.31,.43,'#5caa82',10)}
 for(let x of [-12,0,12]){cylinder(x,0,10.3,.11,2.6,'#5a7374',8);box(x,2.6,10.3,.68,.15,.28,'#d7e7e0')}
 for(let r=0;r<2;r++){const xx=-13.8;let zz=r?9.8:-9.8;cylinder(xx,0,zz,.11,3.1,'#4e6669',8);box(xx+.25,3.03,zz,.65,.22,.27,'#e1e7e2',r?-.3:.3);box(xx+.52,3.04,zz,.12,.16,.23,'#203539')}
 box(15.5,0,-3.1,.64,.85,.7,'#e4b74c');box(15.5,.75,-3.1,.65,.13,.65,'#334b4f');box(15.5,0,3.1,.45,.45,.5,'#c1cdc9');
 // Raised open barrier; gate entry markings.
 box(15.5,.85,-3.1,.17,2.65,.15,'#e9e8de');for(let y=1.08;y<3.3;y+=.58)box(15.5,y,-3.1,.19,.28,.17,'#eb685e');
 ground(18.2,-.28,19.55,.28,'#cddad5',.03);
 // Entry board above the side of the lane.
 cylinder(14.6,0,-4.6,.1,2.9,'#3c5859');cylinder(16.6,0,-4.6,.1,2.9,'#3c5859');box(15.6,2.5,-4.6,2.3,1.12,.16,'#182e2e');
 // Vehicle animation: move through aisle, then into the bay.
 if(moving){let m=moving,u=Math.min(1,(t-m.start)/m.duration);let ease=v=>v*v*(3-2*v);let a=m.path[0],b=m.path[1],c=m.path[2];let first=m.arriving?.66:.34;let pair=u<first?[a,b,ease(u/first)]:[b,c,ease((u-first)/(1-first))];let xx=pair[0][0]+(pair[1][0]-pair[0][0])*pair[2],zz=pair[0][1]+(pair[1][1]-pair[0][1])*pair[2];let ang=u<first?(m.arriving?-Math.PI/2:(m.s.row?Math.PI:0)):(m.arriving?(m.s.row?Math.PI:0):Math.PI/2);
 if(!m.arriving&&!m.cleared&&u>=.37){M.depart(m.s,m.keep);m.cleared=true;log(m.s.id+' vacancy detected',m.keep?'Reservation remains active; yellow LED.':'Sensor cleared; '+(m.s.type==='normal'?'green':'blue')+' LED restored.',M.status(m.s));update()}
 car(xx,zz,ang,m.s.owner?'#e7e7dd':m.s.color);if(u>=1)finishMove(m);
 }
 if(!moving){car(17.7,0,-Math.PI/2,'#dde5e1');}
 const lamps=bays.map(lamp);
 faces.sort((a,b)=>a.d-b.d).forEach(f=>paint(f.p,f.col,f.stroke));
 // Light glow and readable labels stay anchored to real 3D coordinates.
 lamps.forEach(({q,c})=>{let g=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,Math.max(7,scale*.53));g.addColorStop(0,c+'c8');g.addColorStop(1,c+'00');ctx.fillStyle=g;ctx.beginPath();ctx.arc(q.x,q.y,Math.max(7,scale*.53),0,Math.PI*2);ctx.fill();ctx.fillStyle=c;ctx.beginPath();ctx.arc(q.x,q.y,Math.max(3,scale*.13),0,Math.PI*2);ctx.fill()});
 const q=proj([15.6,3.66,-4.6]);labelText('ENTRY',q,10,'#eaf7ef','#203e3d');
 if(!moving)labelText('Click to park',proj([17.7,1.9,0]),10,'#fff','#176a51');
 labelText('NORMAL PARKING',proj([-1,0,-10.2]),Math.max(10,scale*.65),'#f1faf4','#37574f');
 labelText('PREMIUM',proj([6.5,0,10.15]),Math.max(10,scale*.65),'#e8f3ff','#345477');
 let sel=current();const p=proj([sel.x,2.9,sel.z]);labelText(sel.id+' · '+M.label(sel),p,11,'#fff','#203a3aeb');
}
function tick(t){if(dirty||moving){dirty=false;draw(t)}frame=requestAnimationFrame(tick)}
function resize(){const r=canvas.getBoundingClientRect();W=r.width;H=r.height;let d=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(W*d);canvas.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);dirty=true}
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function findAt(x,y){let p={x,y};let a=hit.map(h=>({...h,r:dist(h.center,p)})).sort((a,b)=>a.r-b.r);return a.length&&a[0].r<scale*2.3?a[0].s:null}
canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,yaw,pitch,moved:false};canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag){const r=canvas.getBoundingClientRect(),s=findAt(e.clientX-r.left,e.clientY-r.top);$('tooltip').textContent=s?s.id+' · '+M.label(s):'';return}let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){yaw=drag.yaw+dx*.006;pitch=Math.max(.3,Math.min(1.52,drag.pitch+dy*.004));dirty=true}});
canvas.addEventListener('pointerup',e=>{if(drag&&!drag.moved){const r=canvas.getBoundingClientRect(),point={x:e.clientX-r.left,y:e.clientY-r.top},incoming=proj([17.7,.8,0]);if(!moving&&!guide&&dist(point,incoming)<scale*1.75){const s=current();if(s.occupied||s.offline){msg('Select an available bay first.')}else if(s.type==='premium'&&!s.reserved){msg('Reserve this premium bay on the phone first.')}else drive(s,true)}else{const s=findAt(point.x,point.y);if(s)selectBay(s.id)}}drag=null});
canvas.addEventListener('pointercancel',()=>drag=null);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.68,Math.min(1.6,zoom-e.deltaY*.001));dirty=true},{passive:false});
new ResizeObserver(resize).observe(canvas);reset(true);resize();requestAnimationFrame(tick);
