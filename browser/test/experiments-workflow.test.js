import test from "node:test";import assert from "node:assert/strict";
import {createExperimentState,createConfigurationSnapshot,createConversationBranch,recordExperimentRun,getExperimentLineage,compareExperimentRuns,experimentStorageKey,remapExperimentState,removeConversationSubtree,removeExperimentBranchSubtree} from "../experiments.js";
import {validateWorkflow,evaluateCondition,executeWorkflow,DEFAULT_WORKFLOW} from "../workflow-engine.js";
test("experimental branch snapshots its configuration and links its source",()=>{const config=createConfigurationSnapshot({id:"cfg-a",documents:{prompt:"custom"}});const created=createConversationBranch(createExperimentState(),{sourceTurnId:"turn-12",sourceIndex:12,configuration:config,contextTurns:[{id:"turn-11",user:"avant"}],workspaceSnapshot:{dimensions:{I:"sufficient"}}});config.documents.prompt="changed";assert.equal(created.branch.configurationSnapshot.documents.prompt,"custom");assert.equal(created.branch.sourceTurnId,"turn-12");assert.deepEqual(created.branch.contextTurnIds,["turn-11"]);assert.equal(created.branch.workspaceSnapshot.dimensions.I,"sufficient");const recorded=recordExperimentRun(created.state,{branchId:created.branch.id,sourceTurnId:"turn-12",userMessage:"rejouer",assistantMessage:"résultat",workspaceSnapshotAfter:{dimensions:{I:"changed"}}});assert.equal(recorded.state.runs.length,1);assert.equal(recorded.state.branches[0].workspaceSnapshot.dimensions.I,"changed");assert.equal(getExperimentLineage(recorded.state,created.branch.id).length,1);assert.equal(compareExperimentRuns(recorded.run,recorded.run).sameSource,true);});
test("workflow validates references and executes score before model with explicit output",async()=>{const workflow={schemaVersion:1,start:"score",steps:[{id:"score",type:"score",input:"userMessage",next:"model"},{id:"model",type:"model",input:"score",next:"done"},{id:"done",type:"output"}]};const order=[];const result=await executeWorkflow(workflow,{context:{userMessage:"texte"},executors:{score:async({input})=>{order.push("score");return {I:.8,text:input};},model:async({input})=>{order.push("model");return {received:input};},output:async()=>null}});assert.deepEqual(order,["score","model"]);assert.equal(result.values.model.received.I,.8);});
test("workflow conditions select a branch and reject unsafe operators",async()=>{assert.equal(evaluateCondition({path:"score.I",operator:"gte",value:.5},{score:{I:.8}}),true);const result=await executeWorkflow({schemaVersion:1,start:"check",steps:[{id:"check",type:"condition",condition:{path:"flag"},onTrue:"yes",onFalse:"no"},{id:"yes",type:"output"},{id:"no",type:"output"}]},{context:{flag:true},executors:{output:async()=>null}});assert.equal(result.trace[0].result,true);assert.throws(()=>validateWorkflow({schemaVersion:1,steps:[{id:"x",type:"model",next:"missing"}]}),/inconnue/);assert.throws(()=>evaluateCondition({path:"x",operator:"eval"},{}),/interdit/);});

test("default workflow scores before generation and scores the response",()=>{assert.deepEqual(DEFAULT_WORKFLOW.steps.map(step=>step.type),["score","model","score","output"]);assert.equal(DEFAULT_WORKFLOW.steps[1].input,"userMessage");assert.equal(DEFAULT_WORKFLOW.steps[1].include,undefined,"le scoring utilisateur reste indépendant par défaut");});

test("experiment settings are isolated by project",()=>{
 assert.equal(experimentStorageKey("project-a"),"experiments:project-a");
 assert.notEqual(experimentStorageKey("project-a"),experimentStorageKey("project-b"));
 assert.throws(()=>experimentStorageKey(""),/projet/);
});

test("comparison computes user and assistant score deltas independently",()=>{
 const left={sourceTurnId:"turn-1",userMessage:"same",assistantMessage:"A",scores:{user:{I:.2},assistant:{I:.4}}};
 const right={sourceTurnId:"turn-1",userMessage:"same",assistantMessage:"B",scores:{user:{I:.7},assistant:{I:.1}}};
 const result=compareExperimentRuns(left,right);
 assert.ok(Math.abs(result.scoreDelta.I-.5)<1e-10);
 assert.ok(Math.abs(result.assistantScoreDelta.I+.3)<1e-10);
 assert.equal(result.assistantChanged,true);
});

test("project import remaps branch and run source references to imported turn ids",()=>{
 const state=createExperimentState({branches:[{id:"branch-a",sourceTurnId:"turn-1",contextTurnIds:["turn-0","turn-1"],turnIds:["run-1"]}],runs:[{id:"run-1",branchId:"branch-a",sourceTurnId:"turn-1"}]});
 const remapped=remapExperimentState(state,new Map([["turn-0","new-0"],["turn-1","new-1"]]));
 assert.equal(remapped.branches[0].sourceTurnId,"new-1");
 assert.deepEqual(remapped.branches[0].contextTurnIds,["new-0","new-1"]);
 assert.equal(remapped.runs[0].sourceTurnId,"new-1");
 assert.equal(remapped.branches[0].turnIds[0],"run-1");
});

test("experimental branches retain an edited replay message independently from the source",()=>{
 const config=createConfigurationSnapshot({id:"cfg-replay"});
 const created=createConversationBranch(createExperimentState(),{sourceTurnId:"turn-1",configurationSnapshot:config,initialMessage:"message expérimental"});
 assert.equal(created.branch.initialMessage,"message expérimental");
 assert.equal(created.branch.sourceTurnId,"turn-1");
});

test("sibling variants share a fork point and retain independent configurations",()=>{
 const base=createExperimentState(),sourceTurnId="turn-shared";
 const first=createConversationBranch(base,{name:"Variante A",sourceTurnId,sourceIndex:4,configurationSnapshot:createConfigurationSnapshot({id:"cfg-a"})});
 const second=createConversationBranch(first.state,{name:"Variante B",sourceTurnId,sourceIndex:4,configurationSnapshot:createConfigurationSnapshot({id:"cfg-b"})});
 assert.equal(first.branch.sourceTurnId,second.branch.sourceTurnId);
 assert.notEqual(first.branch.configurationSnapshot.id,second.branch.configurationSnapshot.id);
 assert.equal(second.branch.parentBranchId,"main");
});


test("conversation subtree deletion removes the selected suffix and descendant forks but preserves earlier forks",()=>{
 const state=createExperimentState({
  activeBranchId:"branch-child",
  branches:[
   {id:"branch-before",parentBranchId:"main",sourceTurnId:"turn-1",configurationSnapshot:{id:"cfg-before",parameters:{temperature:.2}},turnIds:["run-before"]},
   {id:"branch-after",parentBranchId:"main",sourceTurnId:"turn-2",configurationSnapshot:{id:"cfg-after"},turnIds:["run-after"]},
   {id:"branch-child",parentBranchId:"branch-after",sourceTurnId:"branch-turn-1",configurationSnapshot:{id:"cfg-child"},turnIds:["run-child"]}
  ],
  runs:[
   {id:"run-before",branchId:"branch-before",trace:[{opaque:"preserve-me"}]},
   {id:"run-after",branchId:"branch-after",trace:[{opaque:"delete-me"}]},
   {id:"run-child",branchId:"branch-child",trace:[{opaque:"delete-too"}]}
  ]
 });
 const turns=[
  {id:"turn-1"},
  {id:"turn-2"},
  {id:"turn-3"},
  {id:"branch-turn-1",experiment:{branchId:"branch-after"}},
  {id:"branch-turn-2",experiment:{branchId:"branch-child"}}
 ];
 const result=removeConversationSubtree(state,{branchId:"main",turnId:"turn-2",turns});
 assert.deepEqual(result.removedTurnIds.sort(),["branch-turn-1","branch-turn-2","turn-2","turn-3"].sort());
 assert.deepEqual(result.removedBranchIds.sort(),["branch-after","branch-child"].sort());
 assert.deepEqual(result.removedRunIds.sort(),["run-after","run-child"].sort());
 assert.deepEqual(result.state.branches.map(x=>x.id),["branch-before"]);
 assert.deepEqual(result.state.runs.map(x=>x.id),["run-before"]);
 assert.deepEqual(result.state.branches[0].configurationSnapshot,{id:"cfg-before",parameters:{temperature:.2}});
 assert.deepEqual(result.state.runs[0].trace,[{opaque:"preserve-me"}]);
 assert.equal(result.state.activeBranchId,"main");
});

test("experiment branch subtree deletion preserves sibling branch payloads and their runs",()=>{
 const state=createExperimentState({
  activeBranchId:"branch-a-child",
  branches:[
   {id:"branch-a",parentBranchId:"main",sourceTurnId:"turn-a",configurationSnapshot:{id:"cfg-a",parameters:{seed:11}}},
   {id:"branch-a-child",parentBranchId:"branch-a",sourceTurnId:"run-a",configurationSnapshot:{id:"cfg-a-child"}},
   {id:"branch-b",parentBranchId:"main",sourceTurnId:"turn-b",configurationSnapshot:{id:"cfg-b",opaque:{keep:true}}}
  ],
  runs:[
   {id:"run-a",branchId:"branch-a",trace:[{step:"a"}]},
   {id:"run-a-child",branchId:"branch-a-child",trace:[{step:"child"}]},
   {id:"run-b",branchId:"branch-b",trace:[{step:"b",payload:"unchanged"}]}
  ]
 });
 const result=removeExperimentBranchSubtree(state,"branch-a");
 assert.deepEqual(result.removedBranchIds.sort(),["branch-a","branch-a-child"].sort());
 assert.deepEqual(result.removedRunIds.sort(),["run-a","run-a-child"].sort());
 assert.deepEqual(result.state.branches,[{id:"branch-b",parentBranchId:"main",sourceTurnId:"turn-b",configurationSnapshot:{id:"cfg-b",opaque:{keep:true}}}]);
 assert.deepEqual(result.state.runs,[{id:"run-b",branchId:"branch-b",trace:[{step:"b",payload:"unchanged"}]}]);
 assert.equal(result.state.activeBranchId,"main");
});


test("schemaVersion 1 experiment JSON round-trips without rewriting opaque user payloads",()=>{
 const persisted={
  schemaVersion:1,
  activeBranchId:"branch-preserved",
  branches:[{
   id:"branch-preserved",name:"Essai",parentBranchId:"main",sourceTurnId:"turn-42",
   configurationId:"cfg-1",
   configurationSnapshot:{id:"cfg-1",documents:{prompt:"texte exact"},parameters:{temperature:.37,seed:123}},
   workspaceSnapshot:{dimensions:{I:"conservé"},customField:{nested:["a","b",3]}},
   projectSnapshot:{metadata:{label:"projet"}},
   contextTurnIds:["turn-40","turn-41"],contextTurns:[{id:"turn-40",content:"historique"}],
   initialMessage:"message expérimental",createdAt:"2026-01-02T03:04:05.000Z",
   turnIds:["run-1"],userDefinedExtension:{keep:true}
  }],
  runs:[{
   id:"run-1",branchId:"branch-preserved",configurationId:"cfg-1",
   sourceTurnId:"turn-42",userMessage:"question",assistantMessage:"réponse",
   trace:[{kind:"model",payload:{opaque:[1,2,3]}}],
   workflowTrace:[{stepId:"model",custom:"unchanged"}],
   model:{provider:"local",model:"model-x",options:{temperature:.37}},
   parameters:{seed:123},scores:{user:{I:.9},assistant:{C:.8}},
   createdAt:"2026-01-02T03:05:05.000Z",extension:{futureSchemaField:"keep"}
  }]
 };
 const normalized=createExperimentState(JSON.parse(JSON.stringify(persisted)));
 assert.equal(normalized.schemaVersion,1);
 assert.equal(normalized.activeBranchId,persisted.activeBranchId);
 assert.deepEqual(normalized.branches,persisted.branches);
 assert.deepEqual(normalized.runs,persisted.runs);
});


test("ordered next arrays skip false destination guards and disabled nodes use the same routing",async()=>{
 const visited=[];
 const result=await executeWorkflow({
  schemaVersion:1,start:"start",steps:[
   {id:"start",type:"model",next:["guarded","fallback"]},
   {id:"guarded",type:"output",when:{path:"allowGuarded"}},
   {id:"fallback",type:"output"}
  ]
 },{context:{allowGuarded:false},executors:{
  model:async()=>({ok:true}),
  output:async({step})=>{visited.push(step.id);return step.id;}
 }});
 assert.deepEqual(visited,["fallback"]);
 assert.equal(result.trace.at(-1).stepId,"fallback");

 const disabledVisited=[];
 const disabled=await executeWorkflow({
  schemaVersion:1,start:"disabled",steps:[
   {id:"disabled",type:"model",enabled:false,next:["guarded","fallback"]},
   {id:"guarded",type:"output",when:{path:"allowGuarded"}},
   {id:"fallback",type:"output"}
  ]
 },{context:{allowGuarded:false},executors:{
  model:async()=>{throw Error("must not execute");},
  output:async({step})=>{disabledVisited.push(step.id);return step.id;}
 }});
 assert.deepEqual(disabledVisited,["fallback"]);
 assert.equal(disabled.trace[0].status,"skipped");
});

test("workflow errors follow onError without following the ordinary next edge",async()=>{
 const visited=[];
 const result=await executeWorkflow({
  schemaVersion:1,start:"fragile",steps:[
   {id:"fragile",type:"model",next:"ordinary",onError:"recovery"},
   {id:"ordinary",type:"output"},
   {id:"recovery",type:"output"}
  ]
 },{executors:{
  model:async()=>{throw Error("expected test failure");},
  output:async({step})=>{visited.push(step.id);return step.id;}
 }});
 assert.deepEqual(visited,["recovery"]);
 assert.equal(result.trace[0].status,"error");
 assert.equal(result.trace[1].stepId,"recovery");
});
