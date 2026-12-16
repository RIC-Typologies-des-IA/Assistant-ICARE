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

theorem true_branch_precedes_next :
    route { id := "condition", kind := .condition,
      next := [{ id := "fallback" }], onTrue := some "yes" }
      .conditionTrue = some "yes" := by decide

theorem false_branch_precedes_next :
    route { id := "condition", kind := .condition,
      next := [{ id := "fallback" }], onFalse := some "no" }
      .conditionFalse = some "no" := by decide

theorem missing_explicit_branch_falls_back_to_first_eligible_next :
    route { id := "condition", kind := .condition,
      next := [{ id := "guarded-off", when := some false }, { id := "fallback" }] }
      .conditionTrue = some "fallback" := by decide

theorem next_array_skips_false_guards_in_order :
    selectNext { id := "step", kind := .model,
      next := [{ id := "off", when := some false },
        { id := "first-eligible" }, { id := "later" }] } = some "first-eligible" := by
  decide

theorem next_array_with_all_false_guards_has_no_successor :
    selectNext { id := "step", kind := .model,
      next := [{ id := "off-a", when := some false },
        { id := "off-b", when := some false }] } = none := by
  decide

theorem disabled_step_uses_ordered_guarded_next :
    route { id := "step", kind := .model,
      next := [{ id := "off", when := some false }, { id := "enabled-next" }] }
      .disabled = some "enabled-next" := by decide

theorem failure_uses_only_error_edge :
    route { id := "model", kind := .model,
      next := [{ id := "ordinary" }], onError := some "recovery" }
      .failed = some "recovery" := by decide

theorem failure_without_error_edge_stops :
    route { id := "model", kind := .model,
      next := [{ id := "ordinary" }] } .failed = none := by decide

end IcareCore.Workflow
