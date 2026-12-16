import IcareCore.Workflow.Types

namespace IcareCore.Workflow

/-- A workflow step's control-flow edges. The JSON/browser representation remains
    the existing schemaVersion 1 shape: next, onTrue, onFalse and onError. -/
structure Step where
  id : String
  kind : NodeKind
  inputFrom : Option String := none
  includeFrom : List String := []
  next : List String := []
  onTrue : Option String := none
  onFalse : Option String := none
  onError : Option String := none
  deriving DecidableEq, Repr

structure Workflow where
  start : String
  steps : List Step
  deriving DecidableEq, Repr

/-- All control-flow destinations, independent of the edge's meaning. -/
def controlFlowTargets (step : Step) : List String :=
  step.next ++ step.onTrue.toList ++ step.onFalse.toList ++ step.onError.toList

/-- Runtime outcomes relevant to choosing a control-flow edge. -/
inductive StepOutcome where
  | succeeded
  | conditionTrue
  | conditionFalse
  | failed
  | disabled
  deriving DecidableEq, Repr

/-- First ordinary successor, matching the browser's normalized next field. -/
def firstNext (step : Step) : Option String :=
  step.next.head?

/-- Pure routing rule. Explicit condition/error edges take precedence over next.
    A failure without onError terminates with no successor, matching JS behavior. -/
def route (step : Step) : StepOutcome → Option String
  | .conditionTrue => step.onTrue.or (firstNext step)
  | .conditionFalse => step.onFalse.or (firstNext step)
  | .failed => step.onError
  | .succeeded => firstNext step
  | .disabled => firstNext step

/-- The Lean model normalizes the existing JS string-or-array next field to a
    list internally. This is not a serialized-format change. -/
def WellFormed (workflow : Workflow) : Prop :=
  let ids := workflow.steps.map Step.id
  workflow.start ∈ ids ∧
  ids.Nodup ∧
  (∀ step ∈ workflow.steps, ∀ target ∈ controlFlowTargets step, target ∈ ids) ∧
  (∀ step ∈ workflow.steps, ∀ sourceId ∈ step.includeFrom,
    ∃ source ∈ workflow.steps,
      source.id = sourceId ∧ accepts step.kind (outputType source.kind) = true) ∧
  (∀ step ∈ workflow.steps, ∀ sourceId,
    step.inputFrom = some sourceId →
      ∃ source ∈ workflow.steps,
        source.id = sourceId ∧ accepts step.kind (outputType source.kind) = true)

def defaultWorkflow : Workflow where
  start := "score-user"
  steps := [
    { id := "score-user", kind := .score, next := ["model"] },
    { id := "model", kind := .model, next := ["score-assistant"] },
    { id := "score-assistant", kind := .score, inputFrom := some "model", next := ["finalize"] },
    { id := "finalize", kind := .output, inputFrom := some "model",
      includeFrom := ["score-user", "score-assistant"] }
  ]

def invalidToolToScoring : Workflow where
  start := "documents"
  steps := [
    { id := "documents", kind := .tool, next := ["scoring"] },
    { id := "scoring", kind := .score, inputFrom := some "documents" }
  ]

/-- A branch destination that does not exist must invalidate the workflow. -/
def invalidMissingErrorTarget : Workflow where
  start := "model"
  steps := [
    { id := "model", kind := .model, onError := some "missing-recovery-step" }
  ]

end IcareCore.Workflow
