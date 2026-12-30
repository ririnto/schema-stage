namespace Topology

inductive Kind where
  | configured
  | observed
  deriving DecidableEq

structure Edge where
  id : String
  source : String
  target : String
  kind : Kind

structure Key where
  source : String
  target : String
  kind : Kind
  deriving DecidableEq

abbrev Groups := Key → List String

def projectedKey (representative : String → String) (edge : Edge) : Key :=
  ⟨representative edge.source, representative edge.target, edge.kind⟩

def appendMember (groups : Groups) (key : Key) (id : String) : Groups :=
  fun lookup => if lookup = key then groups lookup ++ [id] else groups lookup

def accumulate (representative : String → String) : List Edge → Groups → Groups
  | [], groups => groups
  | edge :: rest, groups =>
      accumulate representative rest (appendMember groups (projectedKey representative edge) edge.id)

def expectedMembers (representative : String → String) (edges : List Edge)
    (key : Key) : List String :=
  (edges.filter fun edge => decide (key = projectedKey representative edge)).map Edge.id

/-- Appending a sequence of edges adds exactly the IDs whose directed key matches. -/
theorem accumulate_exact
    (representative : String → String) (edges : List Edge) (groups : Groups) (key : Key) :
    accumulate representative edges groups key =
      groups key ++ expectedMembers representative edges key := by
  induction edges generalizing groups with
  | nil => simp [accumulate, expectedMembers]
  | cons edge rest ih =>
    rw [accumulate, ih]
    by_cases same : key = projectedKey representative edge
    · simp [appendMember, expectedMembers, same, List.append_assoc]
    · simp [appendMember, expectedMembers, same]

/-- Starting empty preserves membership multiplicity before production's final sort. -/
theorem exact_partition
    (representative : String → String) (edges : List Edge) (key : Key) :
    accumulate representative edges (fun _ => []) key =
      expectedMembers representative edges key := by
  simpa using accumulate_exact representative edges (fun _ => []) key

/-- Reversing an edge between distinct representatives changes its group. -/
theorem distinct_directions (source target : String) (kind : Kind) (different : source ≠ target) :
    (⟨source, target, kind⟩ : Key) ≠ ⟨target, source, kind⟩ := by
  intro same
  exact different (congrArg Key.source same)

/-- Configured and observed edges do not share a group even with identical endpoints. -/
theorem distinct_kinds (source target : String) :
    (⟨source, target, Kind.configured⟩ : Key) ≠ ⟨source, target, Kind.observed⟩ := by
  intro same
  cases congrArg Key.kind same

#print axioms exact_partition
#print axioms distinct_directions
#print axioms distinct_kinds

end Topology
