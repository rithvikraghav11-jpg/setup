(function(root){
const colors={normal:'#28c982',premium:'#4e99ff',reserved:'#f5c044',occupied:'#ff5d58',offline:'#9eacb8'};
function initial(){return Array.from({length:16},(_,i)=>({id:i<12?'A'+String(i+1).padStart(2,'0'):'P'+String(i-11).padStart(2,'0'),type:i<12?'normal':'premium',occupied:[0,1,4,6,9,12].includes(i),reserved:false,owner:false,offline:false,x:(i%8-3.5)*3.25,z:i<8?-5.5:5.5,row:i<8?0:1,color:['#c9d7db','#647e93','#d98058','#ece7dc','#8aa9ac','#596c83','#b8c9d8','#cf6d56'][i%8]}))}
function status(s){return s.offline?'offline':s.occupied?'occupied':s.reserved?'reserved':s.type}
function label(s){return {normal:'Normal vacant',premium:'Premium bookable',reserved:'Reserved & empty',occupied:'Occupied',offline:'Sensor offline'}[status(s)]}
function counts(a){return {total:a.length,normal:a.filter(s=>status(s)==='normal').length,premium:a.filter(s=>status(s)==='premium').length,reserved:a.filter(s=>status(s)==='reserved').length,occupied:a.filter(s=>s.occupied).length,offline:a.filter(s=>s.offline).length}}
function book(s,owner=true){if(s.type!=='premium'||status(s)!=='premium')return false;s.reserved=true;s.owner=owner;return true}
function arrive(s){if(s.offline||s.occupied||(s.type==='premium'&&!s.reserved))return false;s.occupied=true;return true}
function depart(s,keep=false){if(!s.occupied||s.offline)return false;s.occupied=false;if(!keep){s.reserved=false;s.owner=false}return true}
function cancel(s){if(s.occupied||!s.reserved)return false;s.reserved=false;s.owner=false;return true}
const api={initial,status,label,counts,book,arrive,depart,cancel,colors};if(typeof module!=='undefined')module.exports=api;else root.ParkingModel=api;
})(globalThis);
