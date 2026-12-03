import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parse } from "parse5";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const branchNavigation = await readFile(new URL("../branch-navigation.js", import.meta.url), "utf8");
const workflowEditor = await readFile(new URL("../workflow-editor.js", import.meta.url), "utf8");
const workflowEngine = await readFile(new URL("../workflow-engine.js", import.meta.url), "utf8");

function walk(node, visit) {
  visit(node);
  for (const child of node.childNodes || []) walk(child, visit);
  if (node.content) walk(node.content, visit);
}

test("HTML has no parser errors, duplicate IDs, or dangling structural references", () => {
  const parseErrors = [];
  const document = parse(html, { onParseError: error => parseErrors.push(error) });
  assert.deepEqual(parseErrors.map(({ code, startLine, startCol }) => ({ code, startLine, startCol })), []);
  const ids = new Map(), references = [];
  walk(document, node => {
    if (!node.attrs) return;
    const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
    if (attrs.id) ids.set(attrs.id, (ids.get(attrs.id) || 0) + 1);
    for (const name of ["for", "aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "aria-activedescendant", "aria-errormessage"]) {
      if (attrs[name]) for (const id of attrs[name].trim().split(/\s+/)) references.push({ name, id });
    }
    if (attrs.href?.startsWith("#") && attrs.href.length > 1) references.push({ name: "href", id: decodeURIComponent(attrs.href.slice(1)) });
  });
  assert.deepEqual([...ids].filter(([, count]) => count > 1), []);
  assert.deepEqual(references.filter(({ id }) => !ids.has(id)), []);
  for (const id of ["radar-latest", "radar-accumulation", "project-history-summary", "messages", "settings-dialog"]) assert.ok(ids.has(id));
  assert.equal(ids.has("project-history-slider"), false);
});

test("conversation tree is focusable and is the only replay navigation control", () => {
  assert.ok(html.includes('id="conversation-branch-tree" class="branch-tree" role="tree" tabindex="0"'));
  assert.ok(html.includes("← / → messages"));
  assert.ok(!html.includes('type="range"'));
  assert.ok(!app.includes("project-history-slider"));
  assert.ok(app.includes('$("conversation-branch-tree")?.addEventListener("keydown"'));
  assert.ok(app.includes('tree.focus({preventScroll:true})'));
});

test("application delegates lineage and source-node navigation to the tested branch model", () => {
  assert.ok(app.includes("buildBranchReplayTimeline(state.turns,branch).turns"));
  assert.ok(app.includes("resolveBranchReplayTimeline(turns,branch,state.experimentState?.branches||[])"));
  assert.ok(app.includes("lineage.sourceIndex"),"les frontières de navigation doivent être dérivées du modèle de lignée");
  assert.ok(app.includes("laneTurns.findIndex(turn=>turn.id===turnId)"),"la sélection doit être résolue par identifiant de tour, pas par position visuelle");
  assert.ok(!app.includes("activeParent&&activeBranch?.sourceTurnId===turnId"),"un clic sur la source originale ne doit jamais être redirigé vers la variante active");
  assert.ok(!app.includes("kind:\"fork\""));
  assert.ok(!app.includes("is-fork"));
  assert.ok(app.includes("lineage.variantNodes.forEach"));
  assert.ok(app.includes("shouldReturnToParentBranch(branch,selected,lineage.sourceIndex)"));
  assert.ok(app.includes("shouldResumeBranchOnForward(preferred,next,preferredLineage.sourceIndex)"));
  assert.ok(branchNavigation.includes("sourceSelectionCount:sourcePosition"));
  assert.ok(branchNavigation.includes("selectionCount:sourcePosition+index+1"));
});

test("aborted variants expose a visible non-selectable marker", () => {
  assert.ok(app.includes('className="branch-time-dot is-empty"'));
  assert.ok(branchNavigation.includes("Variante avortée : aucun échange produit"));
  assert.ok(styles.includes(".branch-time-dot.is-empty"));
});

test("branch creation opens an isolated, editable experiment laboratory", () => {
  for (const id of ["experiment-lab-dialog","experiment-lab-name","experiment-lab-prompt","experiment-lab-prompt-select","experiment-lab-workflow","experiment-lab-workflow-graph","experiment-lab-workflow-json-toggle","experiment-lab-scoring-mode","experiment-lab-endpoint","experiment-lab-model","experiment-lab-run","experiment-lab-save"]) assert.ok(html.includes('id="'+id+'"'));
  assert.ok(app.includes("openBranchExperimentDialog(sourceTurn,null)"));
  assert.ok(app.includes("openBranchExperimentDialog(null,branch)"));
  assert.ok(app.includes("Modifier l’expérience"));
  assert.ok(app.includes("createConfigurationSnapshot({name,parentId"));
  assert.ok(app.includes("experimentWorkflowForScoringMode(workflow,requestedScoringMode)"));
  assert.ok(app.includes('scoringMode==="none"'));
  assert.ok(app.includes('scoringMode==="user"'));
  assert.ok(app.includes('scoringMode==="assistant"'));
  assert.ok(app.includes("validateWorkflow(workflow)"));
  assert.ok(styles.includes(".experiment-lab-dialog"));
  assert.ok(styles.includes(".experiment-lab-workflow-card"));
  assert.ok(app.includes("getPromptLibrary()"));
  assert.ok(app.includes("mountWorkflowEditor({container:$(\"experiment-lab-workflow-graph\""));
  assert.ok(app.includes("experiment-lab-prompt-select"));
  assert.ok(workflowEditor.includes("＋ Condition"));
});

test("selected branch label remains readable in dark mode", () => {
  assert.ok(styles.includes('html[data-theme="dark"] .branch-lane-choice.is-active{background:#29496c;color:#fff'));
});


test("experimental workflow snapshot and graph distinguish user input, model data and aggregated scoring", () => {
  assert.ok(app.includes('delete request.max_tokens'), "clearing max_tokens must clear the saved override");
  assert.ok(workflowEngine.includes('input:"userMessage",next:"score-assistant"'), "the LLM must consume the external user message without score injection by default");
  assert.ok(app.includes("modelReceivesUserScore"), "prompt instructions must reflect whether the workflow injects user scoring");
  assert.ok(workflowEditor.includes("Contexte injecté dans le LLM"), "the experiment editor must expose optional score injection");
  assert.ok(workflowEngine.includes('input:"model",include:["score-user","score-assistant"]'), "the final output must gather both scoring results");
  assert.ok(styles.includes(".workflow-graph-edge-context"), "context edge styling belongs to the stylesheet");
  assert.ok(workflowEditor.includes('workflow-graph-edge-"+kind'), "the editor builds edge classes dynamically");
  assert.ok(workflowEditor.includes("workflow-graph-input-source"));
  assert.ok(workflowEditor.includes("for(const included of step.include||[])"));
  assert.ok(app.includes("let nextState=createExperimentState(state.experimentState)"), "editing must persist a staged state before replacing the live state");
});

test("workflow graph deduplicates edge types and styles the user input in dark mode",()=>{
  assert.ok(workflowEditor.includes("connectedPairs=new Set()"));
  assert.ok(workflowEditor.includes('sourceId==="userMessage"'));
  assert.ok(workflowEditor.indexOf('const sourceId=String(step.input')<workflowEditor.lastIndexOf('const targets=Array.isArray(step[key])'));
  assert.ok(styles.includes('html[data-theme="dark"] .workflow-graph-input-source rect{fill:#172538;stroke:#80a9e0}'));
  assert.ok(styles.includes('html[data-theme="dark"] .workflow-graph-input-source text{fill:#e6eef8}'));
});
