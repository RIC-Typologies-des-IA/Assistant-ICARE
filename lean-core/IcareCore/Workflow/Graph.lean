import IcareCore.Workflow.Types

namespace IcareCore.Workflow

structure Step where
  id : String
  kind : NodeKind
  inputFrom : Option String := none
  includeFrom : List String := []
  next : List String := []
  deriving DecidableEq, Repr

structure Workflow where
  start : String
  steps : List Step
  deriving DecidableEq, Repr

def WellFormed (workflow : Workflow) : Prop :=
  let ids := workflow.steps.map Step.id
  workflow.start ∈ ids ∧
  ids.Nodup ∧
  (∀ step ∈ workflow.steps, ∀ target ∈ step.next, target ∈ ids) ∧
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

end IcareCore.Workflow
