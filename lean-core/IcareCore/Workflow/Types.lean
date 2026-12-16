namespace IcareCore.Workflow

inductive NodeKind where
  | score | model | tool | transform | condition | output
  deriving DecidableEq, BEq, Repr, Inhabited

inductive DataType where
  | message | llmResponse | text | scoreReport | context | document
  | documentSet | json | toolResult | query | boolean | score | number | finalOutput
  deriving DecidableEq, Repr, Inhabited

def NodeKind.all : List NodeKind :=
  [.score, .model, .tool, .transform, .condition, .output]

def nodeKindName : NodeKind → String
  | .score => "score"
  | .model => "model"
  | .tool => "tool"
  | .transform => "transform"
  | .condition => "condition"
  | .output => "output"

def dataTypeName : DataType → String
  | .message => "Message"
  | .llmResponse => "LLMResponse"
  | .text => "Text"
  | .scoreReport => "ScoreReport"
  | .context => "Context"
  | .document => "Document"
  | .documentSet => "DocumentSet"
  | .json => "JSON"
  | .toolResult => "ToolResult"
  | .query => "Query"
  | .boolean => "Boolean"
  | .score => "Score"
  | .number => "Number"
  | .finalOutput => "FinalOutput"

def outputType : NodeKind → DataType
  | .score => .scoreReport
  | .model => .llmResponse
  | .tool => .toolResult
  | .transform => .text
  | .condition => .boolean
  | .output => .finalOutput

def acceptedInputs : NodeKind → List DataType
  | .score => [.message, .llmResponse, .text]
  | .model => [.message, .text, .scoreReport, .context, .document, .documentSet, .json, .toolResult]
  | .tool => [.query, .message, .text, .document, .documentSet, .context, .json, .llmResponse]
  | .transform => [.json, .text, .scoreReport, .llmResponse]
  | .condition => [.boolean, .score, .scoreReport, .number, .text]
  | .output => [.llmResponse, .text, .scoreReport, .document, .json]

def accepts (consumer : NodeKind) (input : DataType) : Bool :=
  (acceptedInputs consumer).contains input

def compatible (producer consumer : NodeKind) : Bool :=
  accepts consumer (outputType producer)

end IcareCore.Workflow
