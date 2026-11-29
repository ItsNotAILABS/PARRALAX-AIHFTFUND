/**
 * Standalone PARRALAX financial research gate; no exchange credentials required.
 * Exits nonzero if any test or syntax check fails.
 */
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
const files=[
 "services/agent-trading/pretrade.test.mjs",
 "services/agent-trading/research-swarm.test.mjs",
 "services/agent-trading/live-workers.test.mjs",
 "services/agent-trading/trusted-evidence.test.mjs",
 "services/agent-trading/execution-quality.test.mjs"
];
const sources=[
 "services/agent-trading/pretrade.mjs","services/agent-trading/server.mjs",
 "services/agent-trading/research-swarm.mjs","services/agent-trading/research-server.mjs",
 "services/agent-trading/trusted-evidence.mjs","services/agent-trading/live-workers.mjs",
 "services/agent-trading/main.mjs","services/agent-trading/research-main.mjs"
];
const steps=[["node",["--test",...files]],...sources.map(p=>["node",["--check",p]])];
const report={schema:"parralax.agent-trading.validation.v1",startedAt:new Date().toISOString(),
 checks:[],overall:"FAIL",financialExecutionVerified:false,solanaSignatures:[]};
for(const [bin,args] of steps){
 const start=Date.now(),r=spawnSync(bin,args,{stdio:"inherit",shell:false});
 report.checks.push({command:[bin,...args].join(" "),exitCode:r.status,durationMs:Date.now()-start});
 if(r.status!==0||r.error){report.failure=String(r.error?.message||"Nonzero exit");break;}
}
if(report.checks.length===steps.length&&report.checks.every(x=>x.exitCode===0))
 report.overall="SOURCE_TESTS_PASS";
report.completedAt=new Date().toISOString();
report.sha256=createHash("sha256").update(JSON.stringify(report.checks)).digest("hex");
mkdirSync("artifacts/agent-trading",{recursive:true});
writeFileSync("artifacts/agent-trading/validation.json",JSON.stringify(report,null,2)+"\n");
console.log("PARRALAX gate:",report.overall);
if(report.overall!=="SOURCE_TESTS_PASS")process.exitCode=1;
