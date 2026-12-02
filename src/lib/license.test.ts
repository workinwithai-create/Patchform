import assert from "node:assert/strict";
import { test } from "node:test";
import { consumeHubSession, fetchLicense, hubLoginUrl } from "./license.ts";

test("login returns to Patchform without selecting a purchase", () => {
  const u = new URL(hubLoginUrl("https://patchform.vercel.app/"));
  assert.equal(u.searchParams.get("next"), "https://patchform.vercel.app/");
  assert.equal(u.searchParams.has("checkout"), false);
});

test("consume a short-lived handoff, scrub the fragment, and use bearer entitlements without cookies", async () => {
  const values = new Map<string,string>();
  const expiry = Math.floor(Date.now()/1000)+300;
  const location = { hostname:"patchform.vercel.app", origin:"https://patchform.vercel.app", pathname:"/", search:"", hash:"#wwa_patch_access=test-token&wwa_patch_expires="+expiry };
  const fakeWindow = { location, history:{state:null, replaceState(_s:unknown,_t:string,url:string){ location.hash = new URL(url,location.origin).hash; }},
    sessionStorage:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)},removeItem:(k:string)=>{values.delete(k)}} };
  const oldFetch=globalThis.fetch;
  Object.defineProperty(globalThis,"window",{value:fakeWindow,configurable:true});
  Object.defineProperty(globalThis,"location",{value:location,configurable:true});
  try {
    assert.equal(consumeHubSession()?.token,"test-token");
    assert.equal(location.hash,"");
    globalThis.fetch=async (_url, init)=>{
      assert.equal(init?.credentials,"omit");
      assert.equal(new Headers(init?.headers).get("Authorization"),"Bearer test-token");
      return Response.json({signedIn:true,hasBundle:true,email:"test@example.com"});
    };
    const result=await fetchLicense();
    assert.equal(result.signedIn,true);
    assert.equal(result.entitled,true);
    assert.equal(result.plan,"pass");
    location.hash="#wwa_patch_access=expired&wwa_patch_expires=1";
    assert.equal(consumeHubSession(),null);
    assert.equal(location.hash,"");
  } finally {
    globalThis.fetch=oldFetch;
    Reflect.deleteProperty(globalThis,"window");
    Reflect.deleteProperty(globalThis,"location");
  }
});
