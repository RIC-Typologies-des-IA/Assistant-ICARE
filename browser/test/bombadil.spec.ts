import { always, extract } from "@antithesishq/bombadil";
export * from "@antithesishq/bombadil/browser/defaults";

// Contract: the browser client is a responsive PWA; its document must remain
// within the active viewport. Narrow content may scroll inside its own panels.
const documentWidth = extract((state) => {
  const root = state.document.documentElement;
  const body = state.document.body;
  return Math.max(root?.scrollWidth ?? 0, body?.scrollWidth ?? 0);
});
const viewportWidth = extract((state) => state.window.innerWidth);

export const documentDoesNotOverflowViewport = always(
  () => documentWidth.current <= viewportWidth.current + 2,
);

// Regression contract: when the workflow graph and anchored-review sidebar
// are both displayed, their boxes must not cover one another. The browser
// smoke suite already asserts their placement at known breakpoints; Bombadil
// explores intermediate viewport widths and action sequences.
const workflowReviewOverlap = extract((state) => {
  const graph =
    state.document.querySelector("#laboratory-workflow-graph .workflow-graph-canvas") ??
    state.document.querySelector("#laboratory-workflow-graph");
  const comments = state.document.querySelector("#laboratory-comments-sidebar");
  if (!graph || !comments) return false;

  const graphRect = graph.getBoundingClientRect();
  const commentsRect = comments.getBoundingClientRect();
  if (
    graphRect.width <= 0 ||
    graphRect.height <= 0 ||
    commentsRect.width <= 0 ||
    commentsRect.height <= 0
  ) return false;

  const graphStyle = state.window.getComputedStyle(graph);
  const commentsStyle = state.window.getComputedStyle(comments);
  if (
    graphStyle.visibility === "hidden" ||
    commentsStyle.visibility === "hidden" ||
    graphStyle.display === "none" ||
    commentsStyle.display === "none"
  ) return false;

  return (
    graphRect.left < commentsRect.right &&
    graphRect.right > commentsRect.left &&
    graphRect.top < commentsRect.bottom &&
    graphRect.bottom > commentsRect.top
  );
});

export const workflowGraphAndCommentSidebarNeverOverlap = always(
  () => !workflowReviewOverlap.current,
);
