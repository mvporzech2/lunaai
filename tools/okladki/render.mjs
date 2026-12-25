// Rysuje okładki kafelków kartą graficzną, bez płatnych generatorów. Użycie: node tools/okladki/render.mjs <folder> [rozmiar] [próbki] [nazwy…]
// Otwiera w tle Edge (albo przeglądarkę z BROWSER), liczy obrazki i zamyka ją po skończeniu.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const NAMES = ["garderoba", "listy", "ulubione", "butelka", "impreza", "plany", "przerwa", "informacje"];
const [out = "public/okladki", size = "960", spp = "500", ...only] = process.argv.slice(2);
const jobs = NAMES.map((name, i) => ({ name, scene: i + 1 })).filter((j) => !only.length || only.includes(j.name));
const browser = process.env.BROWSER ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
mkdirSync(out, { recursive: true });

const page = `<!doctype html><canvas id=c></canvas><script type=module>
const size=${Number(size)},spp=${Number(spp)},jobs=${JSON.stringify(jobs)},tell=(p,b)=>fetch(p,{method:"POST",body:b});
try{
const src=await(await fetch("/glsl")).text(),c=document.getElementById("c");c.width=c.height=size;
const gl=c.getContext("webgl2",{preserveDrawingBuffer:true,powerPreference:"high-performance"});gl.getExtension("EXT_color_buffer_float");
const dbg=gl.getExtension("WEBGL_debug_renderer_info");await tell("/log",dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):"?");
const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x};
const VS="#version 300 es\\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}";
const prog=(fs)=>{const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,VS));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p};
const show=prog("#version 300 es\\nprecision highp float;uniform sampler2D t;uniform float n;out vec4 o;void main(){vec2 r=vec2(textureSize(t,0));vec3 c=texelFetch(t,ivec2(gl_FragCoord.xy),0).rgb/n;c*=.86;c=c*(1.+c*.16)/(1.+c*.52)*1.14;float l=dot(c,vec3(.3,.6,.1));c=max(mix(vec3(l),c,1.14),0.);vec2 q=gl_FragCoord.xy/r-.5;c*=1.-dot(q,q)*.22;o=vec4(pow(clamp(c,0.,1.),vec3(1./1.75)),1);}");
gl.bindVertexArray(gl.createVertexArray());gl.viewport(0,0,size,size);
for(const j of jobs){const t0=performance.now(),p=prog(src.replace("#define PI","#define SCENE "+j.scene+"\\n#define PI"));
 const T=[0,1].map(()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,size,size);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return{t,f}});
 gl.useProgram(p);gl.uniform2f(gl.getUniformLocation(p,"res"),size,size);const fr=gl.getUniformLocation(p,"frame"),px=new Float32Array(4),tiles=size>600?4:2,step=Math.ceil(size/tiles);gl.enable(gl.SCISSOR_TEST);
 for(let i=0;i<spp;i++){gl.bindFramebuffer(gl.FRAMEBUFFER,T[(i+1)%2].f);gl.bindTexture(gl.TEXTURE_2D,T[i%2].t);gl.uniform1f(fr,i);for(let y=0;y<tiles;y++)for(let x=0;x<tiles;x++){gl.scissor(x*step,y*step,step,step);gl.drawArrays(gl.TRIANGLES,0,3)}gl.flush();if(i%8==7){gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,px);await 0}}
 gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(show);gl.bindTexture(gl.TEXTURE_2D,T[spp%2].t);gl.uniform1f(gl.getUniformLocation(show,"n"),spp);gl.drawArrays(gl.TRIANGLES,0,3);
 const b=await new Promise(r=>c.toBlob(r,"image/jpeg",.86));await tell("/out/"+j.name,b);await tell("/log",j.name+" "+Math.round((performance.now()-t0)/100)/10+" s "+gl.getError());for(const x of T){gl.deleteTexture(x.t);gl.deleteFramebuffer(x.f)}}
}catch(e){await tell("/log","BŁĄD "+e.message.slice(0,1500))}
await tell("/done","")</script>`;

let child;
const server = createServer((req, res) => {
  if (req.method === "GET") return req.url === "/glsl" ? res.end(readFileSync(new URL("./sceny.glsl", import.meta.url))) : req.url === "/" ? (res.setHeader("content-type", "text/html"), res.end(page)) : (res.statusCode = 404, res.end());
  const parts = [];
  req.on("data", (d) => parts.push(d)).on("end", () => {
    const body = Buffer.concat(parts), name = req.url.slice(5);
    if (req.url === "/log") console.log(body.toString());
    if (req.url.startsWith("/out/") && NAMES.includes(name)) writeFileSync(join(out, `${name}.jpg`), body);
    res.end();
    if (req.url === "/done") { child.kill(); server.close(); setTimeout(() => process.exit(), 300); }
  });
}).listen(0, "127.0.0.1", () => {
  child = spawn(browser, ["--headless=new", "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--no-first-run", `--user-data-dir=${mkdtempSync(join(tmpdir(), "okladki-"))}`, `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
});
setTimeout(() => { console.log("Za długo, kończę."); child?.kill(); process.exit(1); }, 15 * 60_000);
