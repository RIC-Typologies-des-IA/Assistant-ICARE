import IcareCore.Workflow.Graph

namespace IcareCore.Workflow

theorem score_rejects_tool_result :
    accepts .score .toolResult = false := by decide

theorem model_accepts_tool_result :
    accepts .model .toolResult = true := by decide

theorem output_accepts_score_report :
    accepts .output .scoreReport = true := by decide

theorem default_workflow_is_well_formed :
    WellFormed defaultWorkflow := by decide

theorem tool_result_cannot_feed_scoring :
    ¬ WellFormed invalidToolToScoring := by decide

theorem missing_error_branch_target_is_rejected :
    ¬ WellFormed invalidMissingErrorTarget := by decide

theorem branch_destinations_are_included_in_control_flow :
    ∀ step : Step, ∀ target,
      (step.onTrue = some target ∨ step.onFalse = some target ∨
       step.onError = some target) →
      target ∈ controlFlowTargets step := by
  intro step target h
  simp [controlFlowTargets]
  rcases h with ht | hf | he
  · rw [ht]
    simp
  · rw [hf]
    simp
  · rw [he]
    simp

end IcareCore.Workflow
