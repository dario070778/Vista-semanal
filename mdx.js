/* Separación de voz con MDX-Net (UVR-MDX-NET-Inst_HQ_3, 67 MB) en el navegador.
   Parámetros del modelo: n_fft 6144, hop 1024, 3072 bins, 256 frames. Sin dependencias. */
export const MDX = {N_FFT:6144,HOP:1024,DIM_F:3072,DIM_T:256,SR:44100};
const {N_FFT:N,HOP,DIM_F,DIM_T}=MDX, CH=HOP*(DIM_T-1), TRIM=N/2, GEN=CH-2*TRIM, M=N/3;
/* FFT compleja: potencia de 2 (iterativa) y N=3·2^k por descomposición en 3 */
function mkPow2(n){const rev=new Uint32Array(n),c=new Float64Array(n/2),s=new Float64Array(n/2);let lg=0;while((1<<lg)<n)lg++;
 for(let i=0;i<n;i++){let r=0;for(let b=0;b<lg;b++)if(i&(1<<b))r|=1<<(lg-1-b);rev[i]=r}
 for(let i=0;i<n/2;i++){c[i]=Math.cos(2*Math.PI*i/n);s[i]=-Math.sin(2*Math.PI*i/n)}
 return(re,im,inv)=>{for(let i=0;i<n;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){const h=len>>1,st=n/len;for(let i=0;i<n;i+=len)for(let k=0,t=0;k<h;k++,t+=st){const wr=c[t],wi=inv?-s[t]:s[t];
   const a=i+k,b=a+h,xr=re[b]*wr-im[b]*wi,xi=re[b]*wi+im[b]*wr;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi}}}}
const f2=mkPow2(M),tc=new Float64Array(N),ts=new Float64Array(N);
for(let j=0;j<N;j++){tc[j]=Math.cos(2*Math.PI*j/N);ts[j]=-Math.sin(2*Math.PI*j/N)}
const r0=[new Float64Array(M),new Float64Array(M),new Float64Array(M)],i0=[new Float64Array(M),new Float64Array(M),new Float64Array(M)];
export function fftN(re,im,inv){ // in-place, longitud N
 for(let m=0;m<M;m++)for(let r=0;r<3;r++){r0[r][m]=re[3*m+r];i0[r][m]=im[3*m+r]}
 for(let r=0;r<3;r++)f2(r0[r],i0[r],inv);
 for(let k=0;k<N;k++){const km=k%M;let sr=r0[0][km],si=i0[0][km];
  for(let r=1;r<3;r++){const j=(r*k)%N,wr=tc[j],wi=inv?-ts[j]:ts[j];sr+=r0[r][km]*wr-i0[r][km]*wi;si+=r0[r][km]*wi+i0[r][km]*wr}
  re[k]=sr;im[k]=si}
 if(inv)for(let k=0;k<N;k++){re[k]/=N;im[k]/=N}}
const WIN=new Float64Array(N);for(let n=0;n<N;n++)WIN[n]=0.5*(1-Math.cos(2*Math.PI*n/N));
const FR=(DIM_T-1)*HOP+N,ENV=new Float64Array(FR);for(let t=0;t<DIM_T;t++)for(let n=0;n<N;n++)ENV[t*HOP+n]+=WIN[n]*WIN[n];
const zr=new Float64Array(N),zi=new Float64Array(N);
/* STFT de un trozo estéreo (CH muestras) → tensor [1,4,DIM_F,DIM_T] (Lre,Lim,Rre,Rim) */
export function stftChunk(L,R,out){
 const refl=(x,i)=>{const n=x.length;if(i<0)i=-i;if(i>=n)i=2*(n-1)-i;return x[i]};
 for(let t=0;t<DIM_T;t++){const s=t*HOP-TRIM;
  for(let n=0;n<N;n++){zr[n]=WIN[n]*refl(L,s+n);zi[n]=WIN[n]*refl(R,s+n)}
  fftN(zr,zi,false);
  for(let k=0;k<DIM_F;k++){const q=(N-k)%N,a=zr[k],b=zi[k],c=zr[q],d=zi[q];
   out[(0*DIM_F+k)*DIM_T+t]=(a+c)/2;out[(1*DIM_F+k)*DIM_T+t]=(b-d)/2;
   out[(2*DIM_F+k)*DIM_T+t]=(b+d)/2;out[(3*DIM_F+k)*DIM_T+t]=(c-a)/2}}}
const accL=new Float64Array(FR),accR=new Float64Array(FR);
/* iSTFT: tensor [1,4,DIM_F,DIM_T] → trozo estéreo de CH muestras */
export function istftChunk(inp,L,R){accL.fill(0);accR.fill(0);
 for(let t=0;t<DIM_T;t++){
  zr[0]=inp[(0*DIM_F+0)*DIM_T+t];zi[0]=inp[(2*DIM_F+0)*DIM_T+t];
  for(let k=1;k<DIM_F;k++){const a=inp[(0*DIM_F+k)*DIM_T+t],b=inp[(1*DIM_F+k)*DIM_T+t],c=inp[(2*DIM_F+k)*DIM_T+t],d=inp[(3*DIM_F+k)*DIM_T+t];
   zr[k]=a-d;zi[k]=b+c;zr[N-k]=a+d;zi[N-k]=c-b}
  for(let k=DIM_F;k<=N-DIM_F;k++){zr[k]=0;zi[k]=0}
  fftN(zr,zi,true);const o=t*HOP;
  for(let n=0;n<N;n++){accL[o+n]+=zr[n]*WIN[n];accR[o+n]+=zi[n]*WIN[n]}}
 for(let n=0;n<CH;n++){const e=ENV[n+TRIM]||1;L[n]=accL[n+TRIM]/e;R[n]=accR[n+TRIM]/e}}
/* Separador: devuelve el instrumental (sin voz) de un estéreo a 44,1 kHz */
export class MdxSeparator{
 constructor(o){this.ort=o.ort;this.so=o.sessionOptions||{};this.session=null}
 async load(buf){this.session=await this.ort.InferenceSession.create(buf,this.so)}
 async inst(L,R,onp){const n=L.length,pad=GEN-(n%GEN),tot=n+pad,oL=new Float32Array(tot),oR=new Float32Array(tot);
  const mL=new Float32Array(TRIM+tot+TRIM),mR=new Float32Array(TRIM+tot+TRIM);mL.set(L,TRIM);mR.set(R,TRIM);
  const cl=new Float32Array(CH),cr=new Float32Array(CH),pl=new Float32Array(CH),pr=new Float32Array(CH);
  const nch=tot/GEN;let k=0;
  for(let i=0;i<tot;i+=GEN){cl.set(mL.subarray(i,i+CH));cr.set(mR.subarray(i,i+CH));
   const spec=new Float32Array(4*DIM_F*DIM_T);stftChunk(cl,cr,spec);
   const tin=new this.ort.Tensor("float32",spec,[1,4,DIM_F,DIM_T]);
   const res=await this.session.run({[this.session.inputNames[0]]:tin});const od=res[this.session.outputNames[0]];
   istftChunk(od.data,pl,pr);
   oL.set(pl.subarray(TRIM,TRIM+GEN),i);oR.set(pr.subarray(TRIM,TRIM+GEN),i);
   try{tin.dispose&&tin.dispose();od.dispose&&od.dispose()}catch(e){}
   k++;onp&&onp(k/nch);await new Promise(r=>setTimeout(r,0))}
  return{left:oL.subarray(0,n),right:oR.subarray(0,n)}}}
