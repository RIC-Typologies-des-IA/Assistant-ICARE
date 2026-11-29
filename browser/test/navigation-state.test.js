import test from "node:test";
import assert from "node:assert/strict";
import {readNavigationState,writeProjectNavigation,projectNavigationPosition} from "../navigation-state.js";
class MemoryStorage{data=new Map();getItem(key){return this.data.get(key)||null;}setItem(key,value){this.data.set(key,value);}}
test("navigation remembers the last project and a separate position for each project",()=>{
 const storage=new MemoryStorage();let state=readNavigationState(storage);
 state=writeProjectNavigation(storage,state,"project-a",{branchId:"branch-a",visibleTurnCount:8,scrollY:640});
 state=writeProjectNavigation(storage,state,"project-b",{branchId:"main",visibleTurnCount:3,scrollY:120});
 const restored=readNavigationState(storage);
 assert.equal(restored.lastProjectId,"project-b");
 assert.deepEqual(projectNavigationPosition(restored,"project-a"),{branchId:"branch-a",visibleTurnCount:8,scrollY:640});
 assert.deepEqual(projectNavigationPosition(restored,"project-b"),{branchId:"main",visibleTurnCount:3,scrollY:120});
});
test("invalid or unavailable storage falls back to empty navigation state",()=>{
 assert.deepEqual(readNavigationState({getItem:()=>"{broken"}),{lastProjectId:null,projects:{}});
 assert.deepEqual(writeProjectNavigation(null,{},null,{branchId:"main"}),{});
});
