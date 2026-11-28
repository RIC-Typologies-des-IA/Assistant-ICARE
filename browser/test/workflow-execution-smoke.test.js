import test from "node:test";
import assert from "node:assert/strict";
import { executeWorkflow, DEFAULT_WORKFLOW, collectIncludedWorkflowContext } from "../workflow-engine.js";

const scoreReport={side:"user",scores:{I:.8,C:.6,A:.7,R:.5,E:.9}};
const assistantReport={side:"assistant",scores:{I:.7,C:.8,A:.9,R:.6,E:.5}};

async function run(workflow){
 const observed={modelContext:null,assistantInput:null,final:null};
 const result=await executeWorkflow(workflow,{context:{userMessage:"Je veux comparer deux options."},executors:{
  score:async({step,input})=>step.side==="assistant"?(observed.assistantInput=input,assistantReport):scoreReport,
  model:async({step,context})=>{observed.modelContext=collectIncludedWorkflowContext(step,context);return "Réponse générée par le LLM.";},
  output:async({step,input,context})=>({content:input,included:Object.fromEntries(collectIncludedWorkflowContext(step,context).map(({key,value})=>[key,value]))})
 }});
 observed.final=result.values.finalize;
 return {observed,result};
}

test("smoke: default workflow executes scoring, LLM and final output without injecting user score",async()=>{
 const {observed,result}=await run(structuredClone(DEFAULT_WORKFLOW));
 assert.deepEqual(result.trace.map(item=>item.stepId),["score-user","model","score-assistant","finalize"]);
 assert.deepEqual(observed.modelContext,[]);
 assert.equal(observed.assistantInput,"Réponse générée par le LLM.");
 assert.equal(observed.final.content,"Réponse générée par le LLM.");
 assert.deepEqual(Object.keys(observed.final.included).sort(),["score-assistant","score-user"]);
});

test("smoke: changing model.include changes the context actually observed by the LLM executor",async()=>{
 const experimental=structuredClone(DEFAULT_WORKFLOW);
 experimental.steps.find(step=>step.id==="model").include=["score-user"];
 const {observed,result}=await run(experimental);
 assert.deepEqual(observed.modelContext,[{key:"score-user",value:scoreReport}]);
 assert.equal(result.values.model,"Réponse générée par le LLM.");
 assert.equal(observed.final.content,"Réponse générée par le LLM.");
});

test("smoke: removing the include edge again removes the injected context on the next execution",async()=>{
 const experimental=structuredClone(DEFAULT_WORKFLOW);
 experimental.steps.find(step=>step.id==="model").include=["score-user"];
 experimental.steps.find(step=>step.id==="model").include=[];
 const {observed}=await run(experimental);
 assert.deepEqual(observed.modelContext,[]);
});

test("included context resolves nested data paths and ignores absent include configuration",()=>{
 const context={"score-user":{scores:{I:1}}};
 assert.deepEqual(collectIncludedWorkflowContext({id:"model"},context),[]);
 assert.deepEqual(collectIncludedWorkflowContext({include:["score-user.scores.I","missing"]},context),[
  {key:"score-user.scores.I",value:1}
 ]);
 assert.deepEqual(collectIncludedWorkflowContext({include:["score-user"]},{}),[],"une étape désactivée ne doit pas injecter une valeur absente");
});

test("smoke: disabled scoring nodes remain visible in configuration but are skipped by the executor",async()=>{
 const selected=structuredClone(DEFAULT_WORKFLOW);
 selected.steps.find(step=>step.id==="score-assistant").enabled=false;
 const {observed,result}=await run(selected);
 assert.deepEqual(result.trace.map(item=>[item.stepId,item.status]),[
  ["score-user","success"],["model","success"],["score-assistant","skipped"],["finalize","success"]
 ]);
 assert.equal(observed.assistantInput,null,"the disabled assistant scoring executor must not run");
 assert.equal(observed.final.content,"Réponse générée par le LLM.");
 assert.equal(selected.steps.find(step=>step.id==="score-assistant").enabled,false,"the configured node remains in the workflow definition");
});

test("smoke: disabling user scoring skips the start node and continues with the LLM",async()=>{
 const selected=structuredClone(DEFAULT_WORKFLOW);
 selected.steps.find(step=>step.id==="score-user").enabled=false;
 const {observed,result}=await run(selected);
 assert.deepEqual(result.trace.map(item=>[item.stepId,item.status]),[
  ["score-user","skipped"],["model","success"],["score-assistant","success"],["finalize","success"]
 ]);
 assert.deepEqual(observed.modelContext,[]);
 assert.equal(observed.final.content,"Réponse générée par le LLM.");
});
