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

end IcareCore.Workflow
