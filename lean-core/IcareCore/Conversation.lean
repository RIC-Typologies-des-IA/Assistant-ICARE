import IcareCore.Experiments

namespace IcareCore.Conversation

/-- Stable identity projection for a conversation turn. The original turn payload
    remains opaque and is not copied into the formal model. -/
structure TurnRef where
  id : String
  branchId : String := "main"
  deriving DecidableEq, Repr

/-- Verification projection of the existing experiment/conversation index. -/
structure Index where
  mainTurnIds : List String
  turns : List TurnRef
  branches : List IcareCore.Experiments.BranchRef
  runs : List IcareCore.Experiments.RunRef
  activeBranchId : String
  deriving DecidableEq, Repr

def turnIds (index : Index) : List String :=
  index.mainTurnIds ++ index.turns.map TurnRef.id

def branchIds (index : Index) : List String :=
  index.branches.map IcareCore.Experiments.BranchRef.id

def runIds (index : Index) : List String :=
  index.runs.map IcareCore.Experiments.RunRef.id

/-- Split a linear lane at the first occurrence of the selected turn. The prefix
    survives; the suffix beginning at the selected turn is removed. -/
def splitLaneAt (turnIds : List String) (selected : String) : List String × List String :=
  match turnIds with
  | [] => ([], [])
  | turnId :: rest =>
      if turnId = selected then ([], turnId :: rest)
      else
        let (before, after) := splitLaneAt rest selected
        (turnId :: before, after)

/-- A branch belongs to the deleted subtree if its fork point was deleted, or
    if its parent branch is already in that subtree. This inductive closure mirrors
    the browser's recursive descendant walk. -/
inductive BranchInDeletedSubtree (index : Index) (removedTurns : List String) :
    String → Prop
  | forkPoint {branch : IcareCore.Experiments.BranchRef}
      (hBranch : branch ∈ index.branches)
      (hSource : branch.sourceTurnId ∈ removedTurns) :
      BranchInDeletedSubtree index removedTurns branch.id
  | descendant {branch parent : IcareCore.Experiments.BranchRef}
      (hBranch : branch ∈ index.branches)
      (hParent : parent ∈ index.branches)
      (hParentId : branch.parentBranchId = parent.id)
      (hDeleted : BranchInDeletedSubtree index removedTurns parent.id) :
      BranchInDeletedSubtree index removedTurns branch.id

def RunInDeletedSubtree (index : Index) (removedTurns removedRuns : List String)
    (run : IcareCore.Experiments.RunRef) : Prop :=
  run ∈ index.runs ∧
    (run.id ∈ removedRuns ∨
      BranchInDeletedSubtree index removedTurns run.branchId)

def indexWellFormed (index : Index) : Prop :=
  index.mainTurnIds.Nodup ∧
  (index.turns.map TurnRef.id).Nodup ∧
  (index.branchIds).Nodup ∧
  (index.runIds).Nodup ∧
  (∀ turn ∈ index.turns,
    turn.branchId = "main" ∨ turn.branchId ∈ index.branchIds) ∧
  (∀ branch ∈ index.branches,
    branch.parentBranchId = "main" ∨ branch.parentBranchId ∈ index.branchIds) ∧
  (∀ run ∈ index.runs, run.branchId ∈ index.branchIds)

def emptyIndex : Index where
  mainTurnIds := []
  turns := []
  branches := []
  runs := []
  activeBranchId := "main"

end IcareCore.Conversation
