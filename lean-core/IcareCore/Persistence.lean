namespace IcareCore.Persistence

/-- The IndexedDB stores already shipped by the browser application. -/
inductive Store where
  | projects
  | turns
  | settings
  deriving DecidableEq, Repr

def databaseName : String := "icare-browser"
def databaseVersion : Nat := 1

def storeName : Store → String
  | .projects => "projects"
  | .turns => "turns"
  | .settings => "settings"

def stores : List Store := [.projects, .turns, .settings]

/-- Existing object-store key paths. -/
def keyPath : Store → String
  | .projects => "id"
  | .turns => "id"
  | .settings => "id"

/-- Existing secondary index on the turns store. -/
def indexes : Store → List String
  | .turns => ["projectId"]
  | _ => []

theorem database_version_is_existing_v1 : databaseVersion = 1 := by rfl
theorem existing_database_name_is_preserved : databaseName = "icare-browser" := by rfl
theorem projects_store_is_present : Store.projects ∈ stores := by decide
theorem turns_store_is_present : Store.turns ∈ stores := by decide
theorem settings_store_is_present : Store.settings ∈ stores := by decide
theorem turns_project_index_is_preserved : "projectId" ∈ indexes .turns := by decide
theorem all_existing_stores_use_id_keys :
    ∀ store ∈ stores, keyPath store = "id" := by
  intro store h
  simp [stores] at h
  rcases h with rfl | rfl | rfl <;> rfl

end IcareCore.Persistence
