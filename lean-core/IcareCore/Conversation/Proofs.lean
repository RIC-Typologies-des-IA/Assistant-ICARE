import IcareCore.Conversation

namespace IcareCore.Conversation

theorem empty_conversation_index_is_well_formed :
    indexWellFormed emptyIndex := by decide

theorem deleted_branch_fork_point_is_removed
    (index : Index) (removedTurns : List String)
    (branch : IcareCore.Experiments.BranchRef)
    (hBranch : branch ∈ index.branches)
    (hSource : branch.sourceTurnId ∈ removedTurns) :
    BranchInDeletedSubtree index removedTurns branch.id :=
  BranchInDeletedSubtree.forkPoint hBranch hSource

theorem deleted_branch_descendants_are_removed
    (index : Index) (removedTurns : List String)
    (branch parent : IcareCore.Experiments.BranchRef)
    (hBranch : branch ∈ index.branches)
    (hParent : parent ∈ index.branches)
    (hParentId : branch.parentBranchId = parent.id)
    (hParentDeleted : BranchInDeletedSubtree index removedTurns parent.id) :
    BranchInDeletedSubtree index removedTurns branch.id :=
  BranchInDeletedSubtree.descendant hBranch hParent hParentId hParentDeleted

theorem run_on_deleted_branch_is_removed
    (index : Index) (removedTurns removedRuns : List String)
    (run : IcareCore.Experiments.RunRef)
    (hRun : run ∈ index.runs)
    (hBranch : BranchInDeletedSubtree index removedTurns run.branchId) :
    RunInDeletedSubtree index removedTurns removedRuns run :=
  ⟨hRun, Or.inr hBranch⟩

theorem explicitly_removed_run_is_removed
    (index : Index) (removedTurns removedRuns : List String)
    (run : IcareCore.Experiments.RunRef)
    (hRun : run ∈ index.runs)
    (hId : run.id ∈ removedRuns) :
    RunInDeletedSubtree index removedTurns removedRuns run :=
  ⟨hRun, Or.inl hId⟩

/-- A top-level branch whose fork point survives cannot enter the deleted
    subtree through a parent branch: its parent is the main-lane sentinel. -/
theorem surviving_main_fork_is_not_deleted
    (index : Index) (removedTurns : List String)
    (branch : IcareCore.Experiments.BranchRef)
    (hBranch : branch ∈ index.branches)
    (hParentMain : branch.parentBranchId = "main")
    (hSourceNotRemoved : branch.sourceTurnId ∉ removedTurns)
    (hNoStoredMain : ∀ candidate ∈ index.branches, candidate.id ≠ "main") :
    ¬ BranchInDeletedSubtree index removedTurns branch.id := by
  intro hDeleted
  cases hDeleted with
  | forkPoint hMember hSource =>
      exact hSourceNotRemoved hSource
  | descendant hMember parentMember hParentId hParentDeleted =>
      have hParentIsMain : parent.id = "main" := by
        simpa [hParentMain] using hParentId
      exact hNoStoredMain parent parentMember hParentIsMain

end IcareCore.Conversation
