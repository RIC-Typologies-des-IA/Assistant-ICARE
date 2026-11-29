import test from "node:test";
import assert from "node:assert/strict";
import { validateWorkflow, workflowOutputType, DEFAULT_WORKFLOW } from "../workflow-engine.js";
import { setScoreContextInWorkflow } from "../workflow-editor.js";

const step=(id,type,input)=>({id,type,input});
test("existing default workflow is valid under typed dataflow rules",()=>{
 const workflow={schemaVersion:1,start:"score-user",steps:[
  {...step("score-user","score","userMessage"),side:"user",next:"model"},
  {...step("model","model","score-user"),include:["score-user"],next:"score-assistant"},
  {...step("score-assistant","score","model"),side:"assistant",next:"finish"},
  step("finish","output","model")
 ]};
 assert.equal(validateWorkflow(workflow),true);
 assert.equal(workflow.steps.at(-1).input,"model");
});
test("rejects a document result wired directly into scoring",()=>{
 const workflow={schemaVersion:1,start:"document",steps:[
  {...step("document","tool","userMessage"),tool:"search_reference_documents",next:"scoring"},
  step("scoring","score","document")
 ]};
 assert.throws(()=>validateWorkflow(workflow),/Connexion incompatible.*ToolResult.*Message/);
});
test("accepts scoring output as model context and model output as assistant scoring input",()=>{
 const workflow={schemaVersion:1,start:"score",steps:[
  {...step("score","score","userMessage"),side:"user",next:"model"},
  {...step("model","model","score"),include:["score"],next:"answer-score"},
  {...step("answer-score","score","model"),side:"assistant"}
 ]};
 assert.equal(validateWorkflow(workflow),true);
});
test("rejects missing transition targets",()=>{
 assert.throws(()=>validateWorkflow({schemaVersion:1,start:"a",steps:[{id:"a",type:"model",next:"missing"}]}),/étape inconnue/);
});
test("exposes stable output types for node registry",()=>{
 assert.equal(workflowOutputType({type:"score"}),"ScoreReport");
 assert.equal(workflowOutputType({type:"model"}),"LLMResponse");
});

test("allows a document tool result to enrich the LLM but not scoring",()=>{
 const valid={schemaVersion:1,start:"docs",steps:[
  {...step("docs","tool","userMessage"),name:"search_reference_documents",next:"model"},
  {...step("model","model","docs"),include:["docs"]}
 ]};
 assert.equal(validateWorkflow(valid),true);
 const invalid={schemaVersion:1,start:"docs",steps:[
  {...step("docs","tool","userMessage"),name:"search_reference_documents",next:"score"},
  step("score","score","docs")
 ]};
 assert.throws(()=>validateWorkflow(invalid),/Connexion incompatible.*ToolResult/);
});

test("default workflow sends the user message to the LLM and assistant scoring to the final output",()=>{
 const byId=new Map(DEFAULT_WORKFLOW.steps.map(item=>[item.id,item]));
 assert.equal(validateWorkflow(DEFAULT_WORKFLOW),true);
 assert.equal(byId.get("score-user").input,"userMessage");
 assert.equal(byId.get("model").input,"userMessage");
 assert.equal(byId.get("model").include,undefined,"user scoring is not injected into the LLM by default");
 assert.equal(byId.get("score-assistant").input,"model");
 assert.equal(byId.get("finalize").input,"model");
 assert.deepEqual(byId.get("finalize").include,["score-user","score-assistant"]);
});

test("experimental workflow can explicitly inject user scoring into the LLM context",()=>{const experimental=structuredClone(DEFAULT_WORKFLOW);experimental.steps.find(item=>item.id==="model").include=["score-user"];assert.equal(validateWorkflow(experimental),true);assert.deepEqual(experimental.steps.find(item=>item.id==="model").include,["score-user"]);});

test("standard workflow is consistent with the bundled workflow file",async()=>{
 const fs=await import("node:fs/promises");
 const file=JSON.parse(await fs.readFile(new URL("../workflow.json",import.meta.url),"utf8"));
 assert.deepEqual(file,DEFAULT_WORKFLOW,"le fichier chargé par le laboratoire doit être identique au workflow standard réinitialisé");
 assert.equal(file.steps.filter(step=>step.type==="model").length,1);
 assert.deepEqual(file.steps.find(step=>step.id==="finalize").include,["score-user","score-assistant"]);
});

test("user score remains calculated but can be excluded from model context",()=>{const workflow=structuredClone(DEFAULT_WORKFLOW);const model=workflow.steps.find(step=>step.type==="model");assert.equal(model.input,"userMessage");assert.equal((model.include||[]).includes("score-user"),false);setScoreContextInWorkflow(workflow,"score-user",true);assert.equal(model.include.includes("score-user"),true);setScoreContextInWorkflow(workflow,"score-user",false);assert.equal(model.include,undefined);assert.equal(model.input,"userMessage");assert.equal(workflow.steps.some(step=>step.id==="score-user"&&step.enabled!==false),true);assert.equal(workflow.steps.find(step=>step.id==="score-user").next,"model");});
