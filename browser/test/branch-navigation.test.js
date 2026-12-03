import test from "node:test";
import assert from "node:assert/strict";
import { buildBranchReplayTimeline, validateBranchGraph, shouldReturnToParentBranch, shouldResumeBranchOnForward } from "../branch-navigation.js";
import { removeExperimentBranchSubtree, removeExperimentLeafRun, removeExperimentDescendants } from "../experiments.js";

const turn = (id, branchId = null) => ({ id, experiment: branchId ? { branchId } : null });
const fixture = () => {
  const turns = [turn("a"), turn("b"), turn("source"), turn("variant-1", "v1"), turn("variant-2", "v1")];
  const branch = { id: "v1", sourceTurnId: "source", sourceIndex: 2, contextTurnIds: ["a", "b"] };
  return { turns, branch };
};

test("branch replay contains shared context, source message, then variant messages exactly once", () => {
  const { turns, branch } = fixture();
  const timeline = buildBranchReplayTimeline(turns, branch);
  assert.deepEqual(timeline.turns.map(item => item.id), ["a", "b", "source", "variant-1", "variant-2"]);
  assert.equal(new Set(timeline.turns.map(item => item.id)).size, timeline.turns.length);
  assert.equal(timeline.sourcePosition, 3);
  assert.equal(timeline.sourceSelectionCount, 3);
  assert.deepEqual(timeline.variantNodes.map(node => [node.turn.id, node.position, node.selectionCount]), [
    ["variant-1", 4, 4], ["variant-2", 5, 5]
  ]);
  assert.equal(timeline.emptyMarker, null);
});

test("rewind crosses to the parent only before the source message", () => {
  const { branch } = fixture();
  for (let count = 0; count <= 2; count++) assert.equal(shouldReturnToParentBranch(branch, count), true);
  assert.equal(shouldReturnToParentBranch(branch, 3), false);
  assert.equal(shouldReturnToParentBranch(branch, 4), false);
});

test("aborted branch retains its selectable source and displays a non-selectable empty marker", () => {
  const turns = [turn("one"), turn("source")];
  const branch = { id: "aborted", sourceTurnId: "source", sourceIndex: 1, contextTurnIds: ["one"] };
  const timeline = buildBranchReplayTimeline(turns, branch);
  assert.deepEqual(timeline.turns.map(item => item.id), ["one", "source"]);
  assert.equal(timeline.sourceSelectionCount, 2);
  assert.deepEqual(timeline.emptyMarker, { position: 3, label: "Variante avortée : aucun échange produit" });
  assert.equal(timeline.variantNodes.length, 0);
});

test("nested branch replay uses the parent branch message as its source", () => {
  const turns = [turn("root"), turn("parent-source"), turn("parent-run", "parent"), turn("child-run", "child")];
  const branch = { id: "child", sourceTurnId: "parent-run", sourceIndex: 2, contextTurnIds: ["root", "parent-source"], parentBranchId: "parent" };
  const branches=[{id:"parent",parentBranchId:"main",sourceTurnId:"parent-source",contextTurnIds:["root"]},branch];
  const timeline = buildBranchReplayTimeline(turns, branch, branches);
  assert.deepEqual(timeline.turns.map(item => item.id), ["root", "parent-source", "parent-run", "child-run"]);
  assert.equal(timeline.sourceSelectionCount, 3);
  assert.equal(timeline.variantNodes[0].selectionCount, 4);
});

test("repeated forward/backward navigation preserves the same branch boundary", () => {
  const { branch } = fixture();
  for (let cycle = 0; cycle < 25; cycle++) {
    assert.equal(shouldReturnToParentBranch(branch, 2), true);
    assert.equal(shouldReturnToParentBranch(branch, 3), false);
    assert.equal(shouldReturnToParentBranch(branch, 4), false);
  }
});

test("forward replay resumes the remembered branch exactly when it reaches the source message", () => {
  const { branch } = fixture();
  for (let count = 0; count <= 2; count++) assert.equal(shouldResumeBranchOnForward(branch, count), false);
  assert.equal(shouldResumeBranchOnForward(branch, 3), true);
  assert.equal(shouldResumeBranchOnForward(branch, 4), true);
});

test("removing a branch removes its complete descendant subtree and runs",()=>{
 const state={branches:[
  {id:"parent",parentBranchId:"main",turnIds:["run-1"]},
  {id:"child",parentBranchId:"parent",turnIds:["run-2"]},
  {id:"sibling",parentBranchId:"main",turnIds:["run-3"]}
 ],runs:[
  {id:"run-1",branchId:"parent"},{id:"run-2",branchId:"child"},{id:"run-3",branchId:"sibling"}
 ],activeBranchId:"child"};
 const result=removeExperimentBranchSubtree(state,"parent");
 assert.deepEqual(result.removedBranchIds,["parent","child"]);
 assert.deepEqual(result.removedRunIds,["run-1","run-2"]);
 assert.deepEqual(result.state.branches.map(branch=>branch.id),["sibling"]);
 assert.deepEqual(result.state.runs.map(run=>run.id),["run-3"]);
 assert.equal(result.state.activeBranchId,"main");
});
test("only the terminal run of a branch can be removed as an isolated leaf",()=>{
 const state={branches:[{id:"branch",parentBranchId:"main",turnIds:["run-1","run-2"]}],runs:[{id:"run-1",branchId:"branch"},{id:"run-2",branchId:"branch"}]};
 assert.throws(()=>removeExperimentLeafRun(state,"branch","run-1"),/dernier nœud/);
 const result=removeExperimentLeafRun(state,"branch","run-2");
 assert.deepEqual(result.state.branches[0].turnIds,["run-1"]);
 assert.deepEqual(result.state.runs.map(run=>run.id),["run-1"]);
});
test("a run used as a child branch source cannot be deleted independently",()=>{
 const state={branches:[{id:"parent",parentBranchId:"main",turnIds:["run-1"]},{id:"child",parentBranchId:"parent",sourceTurnId:"run-1",turnIds:[]}],runs:[{id:"run-1",branchId:"parent"}]};
 assert.throws(()=>removeExperimentLeafRun(state,"parent","run-1","run-1"),/source/);
});


test("deleting descendants from a main node removes later messages and every fork rooted there or later",()=>{const turns=[turn("a"),turn("b"),turn("c"),turn("d"),turn("v1-1","v1"),turn("v1-2","v1"),turn("v2-1","v2"),turn("v3-1","v3"),turn("v4-1","v4")];const state={branches:[{id:"v1",parentBranchId:"main",sourceTurnId:"c",turnIds:["r1","r2"]},{id:"v2",parentBranchId:"v1",sourceTurnId:"v1-1",turnIds:["r3"]},{id:"v3",parentBranchId:"main",sourceTurnId:"b",turnIds:["r4"]},{id:"v4",parentBranchId:"main",sourceTurnId:"a",turnIds:["r5"]}],runs:[{id:"r1",branchId:"v1"},{id:"r2",branchId:"v1"},{id:"r3",branchId:"v2"},{id:"r4",branchId:"v3"},{id:"r5",branchId:"v4"}],activeBranchId:"v2"};const result=removeExperimentDescendants(state,{branchId:"main",turnId:"b",turns});assert.deepEqual(new Set(result.removedTurnIds),new Set(["c","d","v1-1","v1-2","v2-1","v3-1"]));assert.deepEqual(result.state.branches.map(x=>x.id),["v4"]);assert.deepEqual(result.state.runs.map(x=>x.id),["r5"]);assert.equal(result.state.activeBranchId,"main");});

test("deleting descendants from a branch node preserves the selected branch and earlier inherited forks",()=>{const turns=[turn("a"),turn("source"),turn("v1-1","v1"),turn("v1-2","v1"),turn("v2-1","v2"),turn("v3-1","v3")];const state={branches:[{id:"v1",parentBranchId:"main",sourceTurnId:"source",turnIds:["r1","r2"]},{id:"v2",parentBranchId:"v1",sourceTurnId:"v1-1",turnIds:["r3"]},{id:"v3",parentBranchId:"v1",sourceTurnId:"source",turnIds:["r4"]}],runs:[{id:"r1",branchId:"v1"},{id:"r2",branchId:"v1"},{id:"r3",branchId:"v2"},{id:"r4",branchId:"v3"}],activeBranchId:"v2"};const result=removeExperimentDescendants(state,{branchId:"v1",turnId:"v1-1",turns});assert.deepEqual(new Set(result.removedTurnIds),new Set(["v1-2","v2-1"]));assert.deepEqual(result.state.branches.map(x=>x.id),["v1","v3"]);assert.deepEqual(result.state.branches.find(x=>x.id==="v1").turnIds,["r1"]);assert.deepEqual(result.state.runs.map(x=>x.id),["r1","r4"]);assert.equal(result.state.activeBranchId,"v1");});


test("deleted context turns cannot leave a stale source boundary or replay offset",()=>{
 const turns=[turn("kept-context"),turn("source"),turn("variant-1","v1"),turn("variant-2","v1")];
 const branch={id:"v1",sourceTurnId:"source",sourceIndex:4,contextTurnIds:["deleted-context","kept-context"]};
 const timeline=buildBranchReplayTimeline(turns,branch);
 assert.deepEqual(timeline.turns.map(item=>item.id),["kept-context","source","variant-1","variant-2"]);
 assert.equal(timeline.sourceIndex,1);
 assert.equal(timeline.sourceSelectionCount,2);
 assert.deepEqual(timeline.variantNodes.map(node=>node.selectionCount),[3,4]);
 assert.equal(shouldReturnToParentBranch(branch,1,timeline.sourceIndex),true);
 assert.equal(shouldReturnToParentBranch(branch,2,timeline.sourceIndex),false);
 assert.equal(shouldResumeBranchOnForward(branch,2,timeline.sourceIndex),true);
});


test("formal lineage derives nested context from the parent prefix, not stale cached offsets or context IDs",()=>{
 const turns=[turn("m1"),turn("m2"),turn("p1","parent"),turn("p2","parent"),turn("c1","child")];
 const parent={id:"parent",parentBranchId:"main",sourceTurnId:"m2",sourceIndex:99,contextTurnIds:["stale-id"]};
 const child={id:"child",parentBranchId:"parent",sourceTurnId:"p1",sourceIndex:0,contextTurnIds:["wrong-context"]};
 const graph=validateBranchGraph(turns,[parent,child]);
 assert.deepEqual(graph.get("parent").turns.map(x=>x.id),["m1","m2","p1","p2"]);
 assert.deepEqual(graph.get("child").turns.map(x=>x.id),["m1","m2","p1","c1"]);
 assert.equal(graph.get("child").sourceIndex,2);
 assert.equal(graph.get("child").sourceSelectionCount,3);
 assert.deepEqual(graph.get("child").variantNodes.map(x=>[x.turn.id,x.selectionCount]),[["c1",4]]);
});

test("a main-lane source node remains a main-lane selection even while its variant is active",()=>{
 const turns=[turn("root"),turn("source"),turn("variant","v1")];
 const branch={id:"v1",parentBranchId:"main",sourceTurnId:"source",contextTurnIds:["root"]};
 const main=turns.filter(x=>!x.experiment?.branchId);
 const clicked=main.findIndex(x=>x.id==="source");
 assert.equal(clicked+1,2);
 assert.equal(buildBranchReplayTimeline(turns,branch,[branch]).turns[clicked].id,"source");
});

test("formal graph validation rejects orphan sources, missing parents and cycles",()=>{
 assert.throws(()=>validateBranchGraph([turn("root")],[{id:"orphan",parentBranchId:"main",sourceTurnId:"missing"}]),/message source/);
 const turns=[turn("root"),turn("p","parent"),turn("c","child")];
 const parent={id:"parent",parentBranchId:"child",sourceTurnId:"c"};
 const child={id:"child",parentBranchId:"parent",sourceTurnId:"p"};
 assert.throws(()=>validateBranchGraph(turns,[parent,child]),/Cycle détecté/);
 assert.throws(()=>validateBranchGraph([turn("root")],[{id:"child",parentBranchId:"missing",sourceTurnId:"root"}]),/parente introuvable/);
});
