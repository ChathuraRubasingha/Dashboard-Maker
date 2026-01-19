# Letter Builder: Metabase Saved Questions Approach

## Overview

Instead of building complex JOIN logic in our application, leverage Metabase's existing "Saved Questions" (Cards) feature. Users create a query in Metabase that joins all required tables, then reference that saved question in the Letter Builder.

---

## How It Works

### Current Flow (Single Table)
```
Letter Builder → Select Database → Select Table → Get Columns → Create Placeholders
```

### Proposed Flow (Saved Questions)
```
Metabase → Create Question (JOIN query) → Save
                    ↓
Letter Builder → Select Database → Select "Saved Question" OR "Table"
                    ↓
Get Result Columns → Create Placeholders → Generate Letters
```

---

## Integration with Existing System

### What Already Exists

Your system already has full Metabase Questions API support:

| Feature | Frontend | Backend | Status |
|---------|----------|---------|--------|
| List Questions | `metabaseService.listQuestions()` | `GET /api/metabase/questions` | ✅ Ready |
| Get Question | `metabaseService.getQuestion(id)` | `GET /api/metabase/questions/{id}` | ✅ Ready |
| Execute Question | `metabaseService.executeQuestion(id)` | `POST /api/metabase/questions/{id}/execute` | ✅ Ready |
| Create Question | `metabaseService.createQuestion()` | `POST /api/metabase/questions` | ✅ Ready |

### Minimal Changes Needed

**Database Schema** - Add 2 new columns:
```python
# letter_templates table
data_source_type = Column(String(20), default='table')  # 'table' or 'question'
question_id = Column(Integer, nullable=True)  # Metabase question ID if using saved question
```

**Letter Service** - Modify data fetching:
```python
async def _fetch_data_for_generation(self, template, id_column, record_id):
    if template.data_source_type == 'question':
        # Execute saved question with filter
        return await self._fetch_from_question(template.question_id, id_column, record_id)
    else:
        # Existing single-table logic
        return await self._fetch_employee_data(...)
```

---

## Implementation Options

### Option A: Simple Question Selection (Recommended)

User selects an existing Metabase saved question.

**Pros:**
- Minimal code changes (~50 lines backend, ~100 lines frontend)
- Users can leverage Metabase's full query builder
- Questions are reusable across multiple templates
- No JOIN logic needed in our app
- Metabase handles query optimization

**Cons:**
- Users need to know how to create questions in Metabase
- Extra step (create question first, then use in Letter Builder)
- Question changes affect all templates using it

**Implementation Effort:** 1-2 days

---

### Option B: Question Builder in Letter Builder

Build a simplified JOIN query builder within Letter Builder that creates a Metabase question behind the scenes.

**Pros:**
- Single unified experience
- Users don't need to leave Letter Builder
- Can auto-save question to a "Letter Builder" collection

**Cons:**
- More complex UI to build
- Duplicating Metabase's functionality
- Need to maintain JOIN builder logic
- Users may not understand what's happening

**Implementation Effort:** 1-2 weeks

---

### Option C: Hybrid - Question Selection with Preview

Show existing questions with ability to preview/test before using.

**Pros:**
- Best of both worlds
- Users can verify question returns expected data
- Clear understanding of data structure

**Cons:**
- Slightly more UI work than Option A

**Implementation Effort:** 3-4 days

---

## Recommended Implementation: Option A (Simple Selection)

### Schema Changes

```python
# backend/app/models/letter_template.py

class LetterTemplate(Base):
    __tablename__ = "letter_templates"

    # ... existing fields ...

    # Data source - either table or saved question
    data_source_type = Column(String(20), default='table')  # 'table' | 'question'
    question_id = Column(Integer, nullable=True)  # Metabase saved question ID

    # Keep existing fields for backward compatibility
    database_id = Column(Integer, nullable=True)
    table_id = Column(Integer, nullable=True)
    table_name = Column(String(255), nullable=True)
```

### Migration

```python
# backend/alembic/versions/add_question_support_to_letter_templates.py

def upgrade():
    op.add_column('letter_templates',
        sa.Column('data_source_type', sa.String(20), nullable=True, server_default='table')
    )
    op.add_column('letter_templates',
        sa.Column('question_id', sa.Integer(), nullable=True)
    )

def downgrade():
    op.drop_column('letter_templates', 'question_id')
    op.drop_column('letter_templates', 'data_source_type')
```

### Backend Changes

```python
# backend/app/services/letter_service.py

async def _fetch_data_for_generation(
    self,
    template: LetterTemplate,
    id_column: str,
    record_ids: List[str]
) -> List[Dict[str, Any]]:
    """Fetch data from either table or saved question."""

    if template.data_source_type == 'question' and template.question_id:
        return await self._fetch_from_question(
            template.question_id,
            id_column,
            record_ids
        )
    else:
        # Existing single-table logic
        results = []
        for record_id in record_ids:
            data = await self._fetch_employee_data(
                template.database_id,
                template.table_id,
                id_column,
                record_id
            )
            if data:
                results.append(data)
        return results

async def _fetch_from_question(
    self,
    question_id: int,
    id_column: str,
    record_ids: List[str]
) -> List[Dict[str, Any]]:
    """Execute a saved question and filter results."""

    # Get question details
    question = await self.metabase.get_question(question_id)

    # Execute the question
    result = await self.metabase.execute_question(question_id)

    if not result or 'data' not in result:
        return []

    # Parse result
    cols = result['data'].get('cols', [])
    rows = result['data'].get('rows', [])
    column_names = [c.get('name', f'col_{i}') for i, c in enumerate(cols)]

    # Find id_column index
    id_col_index = None
    for i, name in enumerate(column_names):
        if name.lower() == id_column.lower():
            id_col_index = i
            break

    if id_col_index is None:
        raise ValueError(f"ID column '{id_column}' not found in question results")

    # Filter and convert to dicts
    results = []
    record_ids_set = set(str(rid) for rid in record_ids)

    for row in rows:
        row_id = str(row[id_col_index]) if row[id_col_index] is not None else ''
        if row_id in record_ids_set:
            results.append(dict(zip(column_names, row)))

    return results

async def get_question_columns(self, question_id: int) -> List[Dict[str, Any]]:
    """Get columns from a saved question's result set."""

    # Get question metadata
    question = await self.metabase.get_question(question_id)

    # For native queries, execute to get columns
    # For MBQL queries, can extract from result_metadata
    result_metadata = question.get('result_metadata', [])

    if result_metadata:
        return [
            {
                'name': col.get('name'),
                'display_name': col.get('display_name', col.get('name')),
                'base_type': col.get('base_type', 'type/Text'),
            }
            for col in result_metadata
        ]

    # Fallback: execute query to get columns
    result = await self.metabase.execute_question(question_id)
    cols = result.get('data', {}).get('cols', [])

    return [
        {
            'name': col.get('name'),
            'display_name': col.get('display_name', col.get('name')),
            'base_type': col.get('base_type', 'type/Text'),
        }
        for col in cols
    ]
```

### New API Endpoint

```python
# backend/app/api/routes/letters.py

@router.get("/questions/{question_id}/columns", response_model=TableColumnsResponse)
async def get_question_columns(
    question_id: int,
    db: AsyncSession = Depends(get_db),
    _: str = Depends(verify_api_key)
):
    """Get available columns from a Metabase saved question."""
    service = LetterService(db)
    columns = await service.get_question_columns(question_id)
    return {"columns": columns}
```

### Frontend Changes

```tsx
// frontend/src/pages/LetterBuilder.tsx

// Add state for data source type
const [dataSourceType, setDataSourceType] = useState<'table' | 'question'>('table')
const [selectedQuestionId, setSelectedQuestionId] = useState<number | null>(null)

// Fetch questions when database is selected
const { data: questions } = useQuery({
  queryKey: ['metabase-questions', databaseId],
  queryFn: () => metabaseService.listQuestions(),
  enabled: !!databaseId && dataSourceType === 'question',
})

// Fetch columns from question
const { data: questionColumns } = useQuery({
  queryKey: ['question-columns', selectedQuestionId],
  queryFn: () => letterService.getQuestionColumns(selectedQuestionId!),
  enabled: !!selectedQuestionId,
})

// Update columns when question changes
useEffect(() => {
  if (questionColumns) {
    setTableColumns(questionColumns)
  }
}, [questionColumns])
```

```tsx
// In the sidebar, add data source type selector:

{/* Data Source Type Toggle */}
<div className="flex gap-2 mb-4">
  <button
    onClick={() => setDataSourceType('table')}
    className={clsx(
      'flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors',
      dataSourceType === 'table'
        ? 'bg-blue-100 text-blue-700 border border-blue-300'
        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
    )}
  >
    <Table2 className="w-4 h-4 inline mr-1" />
    Table
  </button>
  <button
    onClick={() => setDataSourceType('question')}
    className={clsx(
      'flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors',
      dataSourceType === 'question'
        ? 'bg-purple-100 text-purple-700 border border-purple-300'
        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
    )}
  >
    <FileQuestion className="w-4 h-4 inline mr-1" />
    Saved Query
  </button>
</div>

{/* Question Selector (when question type selected) */}
{dataSourceType === 'question' && (
  <div className="space-y-2">
    <label className="text-sm font-medium">Saved Question</label>
    <select
      value={selectedQuestionId || ''}
      onChange={(e) => setSelectedQuestionId(Number(e.target.value) || null)}
      className="w-full border rounded-lg p-2"
    >
      <option value="">Select a saved question...</option>
      {questions?.map(q => (
        <option key={q.id} value={q.id}>
          {q.name}
        </option>
      ))}
    </select>
    {selectedQuestionId && (
      <a
        href={`${METABASE_URL}/question/${selectedQuestionId}`}
        target="_blank"
        className="text-xs text-blue-600 hover:underline flex items-center gap-1"
      >
        <ExternalLink className="w-3 h-3" />
        View in Metabase
      </a>
    )}
  </div>
)}
```

---

## Comparison: All Three Approaches

| Aspect | Custom JOINs | User Config JOINs | Saved Questions |
|--------|--------------|-------------------|-----------------|
| **Implementation Time** | 2-3 weeks | 1-2 weeks | 1-2 days |
| **Code Complexity** | High | Medium | Low |
| **User Learning Curve** | Low | Medium | Low (if knows Metabase) |
| **Query Performance** | We control | We control | Metabase optimizes |
| **Maintenance Burden** | High | Medium | Low |
| **Flexibility** | Full control | Good | Full (via Metabase) |
| **Reusability** | Per template | Per template | Across templates |
| **Error Handling** | Complex | Medium | Metabase handles |

---

## Bulk Generation with Saved Questions

### Challenge
Saved questions may return large result sets. We need efficient filtering.

### Solution: Two Strategies

**Strategy 1: Client-Side Filtering (Simple)**
```python
# Execute question, filter in Python
result = await metabase.execute_question(question_id)
filtered = [row for row in result if row[id_col] in record_ids]
```

**Pros:** Simple, works with any question
**Cons:** Inefficient for large datasets

**Strategy 2: Parameterized Questions (Efficient)**
```python
# Create question with parameters
# In Metabase, add: WHERE employee_id IN {{ids}}
result = await metabase.execute_question(question_id, params={'ids': record_ids})
```

**Pros:** Efficient, database-level filtering
**Cons:** Requires question to have parameter defined

### Recommendation for Bulk Generation

1. For small datasets (<1000 records): Use Strategy 1 (client-side filtering)
2. For large datasets:
   - Guide users to create parameterized questions
   - Or use native query with dynamic WHERE clause

```python
async def _fetch_from_question_bulk(
    self,
    question_id: int,
    id_column: str,
    record_ids: List[str],
    batch_size: int = 500
) -> List[Dict[str, Any]]:
    """Efficiently fetch bulk data from a saved question."""

    question = await self.metabase.get_question(question_id)
    database_id = question.get('database_id')

    # Check if question has template tags (parameters)
    has_params = bool(question.get('dataset_query', {}).get('native', {}).get('template-tags'))

    if has_params:
        # Use parameterized execution
        return await self._execute_parameterized_question(question_id, id_column, record_ids)

    # For small sets, execute and filter
    if len(record_ids) <= 500:
        result = await self.metabase.execute_question(question_id)
        return self._filter_question_results(result, id_column, record_ids)

    # For large sets without params, batch process
    all_results = []
    for i in range(0, len(record_ids), batch_size):
        batch = record_ids[i:i + batch_size]
        result = await self.metabase.execute_question(question_id)
        filtered = self._filter_question_results(result, id_column, batch)
        all_results.extend(filtered)

    return all_results
```

---

## UI/UX Flow

### Creating a Template with Saved Question

1. User opens Letter Builder
2. Selects "Saved Query" tab instead of "Table"
3. Sees list of available Metabase questions
4. Selects a question
5. Columns from query result appear as available placeholders
6. User creates letter content with placeholders
7. Saves template (stores `question_id` instead of `table_id`)

### Generating Letters

1. User clicks "Generate" on a template
2. System detects `data_source_type = 'question'`
3. User enters employee IDs
4. System executes question and filters results
5. Generates PDFs with merged data

---

## Pros & Cons Summary

### Pros

1. **Minimal Development** - Leverage existing Metabase integration
2. **Full SQL Power** - Complex JOINs, CTEs, window functions all available
3. **Query Optimization** - Metabase handles query planning
4. **Reusability** - Same question can power multiple templates
5. **Separation of Concerns** - Data logic in Metabase, presentation in Letter Builder
6. **No Schema Changes** - Questions don't require DB migrations
7. **Version Control** - Metabase tracks question history
8. **Performance** - Metabase caching for repeated queries

### Cons

1. **External Dependency** - User needs Metabase knowledge
2. **Two-Step Process** - Create question first, then use in Letter Builder
3. **Sync Issues** - If question changes, templates may break
4. **Large Results** - Need filtering strategy for bulk generation
5. **Parameter Complexity** - For efficient bulk, need parameterized questions

---

## Migration Path

### Phase 1: Add Question Support (Week 1)
- Add `data_source_type` and `question_id` columns
- Add question selection UI
- Implement `_fetch_from_question` method
- Test with single letter generation

### Phase 2: Bulk Generation (Week 2)
- Implement batch fetching from questions
- Add parameterized question support
- Performance testing with 1000+ records

### Phase 3: UX Improvements (Optional)
- Add question preview in Letter Builder
- Show question SQL/description
- Add "Create Question" link to Metabase

---

## Example: Complete User Journey

### Step 1: Create Question in Metabase

```sql
-- Saved as "Employee Benefits Data"
SELECT
    e.id as employee_id,
    e.full_name,
    e.email,
    e.hire_date,
    d.name as department_name,
    b.request_no as benefit_request_no,
    b.amount as benefit_amount,
    b.status as benefit_status,
    m.full_name as manager_name
FROM employees e
LEFT JOIN departments d ON e.department_id = d.id
LEFT JOIN benefit_requests b ON e.id = b.employee_id
LEFT JOIN employees m ON e.manager_id = m.id
WHERE b.status = 'approved'
```

### Step 2: Use in Letter Builder

1. Open Letter Builder → Create New Template
2. Select "Saved Query" tab
3. Choose "Employee Benefits Data" question
4. Available columns appear:
   - employee_id, full_name, email, hire_date
   - department_name
   - benefit_request_no, benefit_amount, benefit_status
   - manager_name
5. Write letter: "Dear @{full_name}, Your benefit request @{benefit_request_no}..."
6. Save template

### Step 3: Generate Letters

1. Click "Generate" on template
2. Enter employee IDs: "101, 102, 103"
3. Select ID column: "employee_id"
4. System executes question, filters to those 3 employees
5. Generates 3 PDFs with personalized data

---

## Conclusion

The **Saved Questions approach** is the best balance of:
- **Minimal implementation effort** (1-2 days)
- **Maximum flexibility** (full SQL power)
- **Low maintenance** (Metabase handles complexity)

It integrates seamlessly with your existing Metabase service and requires only:
- 2 new database columns
- 1 new API endpoint
- ~100 lines of backend code
- ~150 lines of frontend code

Users who need multi-table data simply create a Metabase question first, then reference it in Letter Builder.
