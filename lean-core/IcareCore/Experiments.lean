namespace IcareCore.Experiments

/-- Stable references extracted from the existing schemaVersion 1 branch record.
    Snapshot payloads, turns, timestamps and configuration JSON remain opaque and
    are deliberately not decoded or rewritten by this model. -/
structure BranchRef where
  id : String
  parentBranchId : String
  sourceTurnId : Option String
  deriving DecidableEq, Repr

/-- Stable references extracted from an existing experiment run. -/
structure RunRef where
  id : String
  branchId : String
  deriving DecidableEq, Repr

/-- A verification-only projection of the existing browser experiment state. -/
structure ExperimentIndex where
  activeBranchId : String
  branches : List BranchRef
  runs : List RunRef
  deriving DecidableEq, Repr

def branchIds (state : ExperimentIndex) : List String :=
  state.branches.map BranchRef.id

def runIds (state : ExperimentIndex) : List String :=
  state.runs.map RunRef.id

/-- The existing "main" lane is a sentinel, not a stored branch record. -/
def ExperimentsWellFormed (state : ExperimentIndex) : Prop :=
  (branchIds state).Nodup ∧
  (runIds state).Nodup ∧
  (state.activeBranchId = "main" ∨ state.activeBranchId ∈ branchIds state) ∧
  (∀ branch ∈ state.branches,
    branch.parentBranchId = "main" ∨ branch.parentBranchId ∈ branchIds state) ∧
  (∀ run ∈ state.runs, run.branchId ∈ branchIds state)

def emptyExperimentIndex : ExperimentIndex where
  activeBranchId := "main"
  branches := []
  runs := []

def danglingRunExperimentIndex : ExperimentIndex where
  activeBranchId := "main"
  branches := []
  runs := [{ id := "run-1", branchId := "missing-branch" }]

end IcareCore.Experiments
