"""
MBQL to SQL Converter

Converts Metabase MBQL (Metabase Query Language) queries to raw SQL.
This enables direct database queries bypassing Metabase's row limits.

Supported MBQL features:
- source-table
- fields (with field references)
- filter (with various operators)
- aggregation (count, sum, avg, min, max, distinct)
- breakout (GROUP BY)
- order-by (ASC/DESC)
- limit (ignored for exports - we want all rows)
- joins (basic support)
"""

from typing import Dict, Any, List, Optional, Tuple, Union
import re


class MBQLToSQLConverter:
    """
    Converts MBQL queries to SQL.

    Note: This converter handles common MBQL patterns. Complex queries
    may need direct SQL execution instead.
    """

    def __init__(self, table_metadata: Dict[int, Dict[str, Any]] = None):
        """
        Initialize converter.

        Args:
            table_metadata: Optional dict mapping table_id to table info
                           {table_id: {"name": "users", "schema": "public", "fields": [...]}}
        """
        self.table_metadata = table_metadata or {}
        self.field_metadata: Dict[int, Dict[str, Any]] = {}

        # Build field lookup from table metadata
        if table_metadata:
            for table_id, table_info in table_metadata.items():
                for field in table_info.get("fields", []):
                    self.field_metadata[field.get("id")] = {
                        "name": field.get("name"),
                        "table_id": table_id,
                        "table_name": table_info.get("name"),
                        "base_type": field.get("base_type"),
                    }

    def convert(
        self,
        mbql_query: Dict[str, Any],
        include_limit: bool = False
    ) -> str:
        """
        Convert MBQL query to SQL.

        Args:
            mbql_query: MBQL query object (the 'query' part, not the full request)
            include_limit: Whether to include LIMIT clause (False for exports)

        Returns:
            SQL query string
        """
        # Handle wrapped query structure
        if "query" in mbql_query and "database" in mbql_query:
            mbql_query = mbql_query["query"]

        # Extract MBQL components
        source_table = mbql_query.get("source-table")
        fields = mbql_query.get("fields", [])
        filters = mbql_query.get("filter")
        aggregations = mbql_query.get("aggregation", [])
        breakouts = mbql_query.get("breakout", [])
        order_by = mbql_query.get("order-by", [])
        limit = mbql_query.get("limit")
        joins = mbql_query.get("joins", [])

        # Build SQL parts
        select_clause = self._build_select(fields, aggregations, breakouts)
        from_clause = self._build_from(source_table, joins)
        where_clause = self._build_where(filters)
        group_by_clause = self._build_group_by(breakouts, aggregations)
        order_by_clause = self._build_order_by(order_by)
        limit_clause = self._build_limit(limit) if include_limit else ""

        # Combine
        sql_parts = [
            f"SELECT {select_clause}",
            f"FROM {from_clause}",
        ]

        if where_clause:
            sql_parts.append(f"WHERE {where_clause}")

        if group_by_clause:
            sql_parts.append(f"GROUP BY {group_by_clause}")

        if order_by_clause:
            sql_parts.append(f"ORDER BY {order_by_clause}")

        if limit_clause:
            sql_parts.append(limit_clause)

        return "\n".join(sql_parts)

    def _resolve_field(self, field_ref: Union[List, str, int]) -> str:
        """
        Resolve a field reference to a column name.

        Field references can be:
        - ["field", field_id, options]
        - ["field", "column_name", options]
        - field_id (integer)
        - "column_name" (string)
        """
        if isinstance(field_ref, str):
            return self._quote_identifier(field_ref)

        if isinstance(field_ref, int):
            # Look up field by ID
            if field_ref in self.field_metadata:
                return self._quote_identifier(self.field_metadata[field_ref]["name"])
            return f"field_{field_ref}"

        if isinstance(field_ref, list):
            if field_ref[0] == "field":
                field_id_or_name = field_ref[1]
                options = field_ref[2] if len(field_ref) > 2 else {}

                if isinstance(field_id_or_name, int):
                    # Field ID
                    if field_id_or_name in self.field_metadata:
                        col_name = self.field_metadata[field_id_or_name]["name"]
                    else:
                        col_name = f"field_{field_id_or_name}"
                else:
                    # Field name
                    col_name = field_id_or_name

                # Handle join alias
                if options and options.get("join-alias"):
                    return f"{self._quote_identifier(options['join-alias'])}.{self._quote_identifier(col_name)}"

                return self._quote_identifier(col_name)

            # Expression (e.g., ["expression", "alias"])
            if field_ref[0] == "expression":
                return self._quote_identifier(field_ref[1])

        return str(field_ref)

    def _resolve_table(self, table_ref: Union[int, str]) -> str:
        """Resolve a table reference to a table name."""
        if isinstance(table_ref, int):
            if table_ref in self.table_metadata:
                table_info = self.table_metadata[table_ref]
                schema = table_info.get("schema")
                name = table_info.get("name")
                if schema:
                    return f"{self._quote_identifier(schema)}.{self._quote_identifier(name)}"
                return self._quote_identifier(name)
            return f"table_{table_ref}"
        return self._quote_identifier(str(table_ref))

    def _quote_identifier(self, identifier: str) -> str:
        """Quote a SQL identifier."""
        # Don't quote if already quoted or contains special characters
        if identifier.startswith('"') or identifier.startswith('`'):
            return identifier
        # Use double quotes (ANSI SQL standard)
        return f'"{identifier}"'

    def _build_select(
        self,
        fields: List,
        aggregations: List,
        breakouts: List
    ) -> str:
        """Build SELECT clause."""
        if not fields and not aggregations:
            return "*"

        select_parts = []

        # Add breakout fields first (they'll be in GROUP BY)
        for breakout in breakouts:
            select_parts.append(self._resolve_field(breakout))

        # Add aggregations
        for agg in aggregations:
            select_parts.append(self._build_aggregation(agg))

        # Add explicit fields
        for field in fields:
            resolved = self._resolve_field(field)
            if resolved not in select_parts:
                select_parts.append(resolved)

        return ", ".join(select_parts) if select_parts else "*"

    def _build_aggregation(self, agg: List) -> str:
        """Build an aggregation expression."""
        if not agg:
            return "COUNT(*)"

        agg_type = agg[0].lower() if isinstance(agg[0], str) else agg[0]

        if agg_type == "count":
            if len(agg) > 1:
                return f"COUNT({self._resolve_field(agg[1])})"
            return "COUNT(*)"

        if agg_type == "sum":
            return f"SUM({self._resolve_field(agg[1])})"

        if agg_type == "avg":
            return f"AVG({self._resolve_field(agg[1])})"

        if agg_type == "min":
            return f"MIN({self._resolve_field(agg[1])})"

        if agg_type == "max":
            return f"MAX({self._resolve_field(agg[1])})"

        if agg_type == "distinct":
            return f"COUNT(DISTINCT {self._resolve_field(agg[1])})"

        if agg_type == "sum-where":
            return f"SUM(CASE WHEN {self._build_filter_clause(agg[2])} THEN {self._resolve_field(agg[1])} ELSE 0 END)"

        if agg_type == "count-where":
            return f"COUNT(CASE WHEN {self._build_filter_clause(agg[1])} THEN 1 END)"

        return f"{agg_type.upper()}(*)"

    def _build_from(self, source_table: Union[int, str], joins: List) -> str:
        """Build FROM clause with optional JOINs."""
        from_clause = self._resolve_table(source_table)

        for join in joins:
            join_clause = self._build_join(join)
            from_clause += f"\n{join_clause}"

        return from_clause

    def _build_join(self, join: Dict[str, Any]) -> str:
        """Build a single JOIN clause."""
        source_table = join.get("source-table")
        alias = join.get("alias")
        condition = join.get("condition")
        strategy = join.get("strategy", "left-join")

        # Determine join type
        join_type = {
            "left-join": "LEFT JOIN",
            "right-join": "RIGHT JOIN",
            "inner-join": "INNER JOIN",
            "full-join": "FULL OUTER JOIN",
        }.get(strategy, "LEFT JOIN")

        # Build join clause
        table_name = self._resolve_table(source_table)
        alias_clause = f" AS {self._quote_identifier(alias)}" if alias else ""

        # Build ON condition
        on_clause = self._build_filter_clause(condition) if condition else "1=1"

        return f"{join_type} {table_name}{alias_clause} ON {on_clause}"

    def _build_where(self, filters: Optional[List]) -> str:
        """Build WHERE clause."""
        if not filters:
            return ""
        return self._build_filter_clause(filters)

    def _build_filter_clause(self, filter_expr: List) -> str:
        """Build a filter expression recursively."""
        if not filter_expr:
            return "1=1"

        operator = filter_expr[0]

        # Compound operators
        if operator == "and":
            clauses = [self._build_filter_clause(f) for f in filter_expr[1:]]
            return f"({' AND '.join(clauses)})"

        if operator == "or":
            clauses = [self._build_filter_clause(f) for f in filter_expr[1:]]
            return f"({' OR '.join(clauses)})"

        if operator == "not":
            return f"NOT ({self._build_filter_clause(filter_expr[1])})"

        # Comparison operators - use _format_value_or_field to handle field refs on right side
        if operator == "=":
            field = self._resolve_field(filter_expr[1])
            value = self._format_value_or_field(filter_expr[2])
            return f"{field} = {value}"

        if operator == "!=":
            field = self._resolve_field(filter_expr[1])
            value = self._format_value_or_field(filter_expr[2])
            return f"{field} != {value}"

        if operator == ">":
            field = self._resolve_field(filter_expr[1])
            value = self._format_value_or_field(filter_expr[2])
            return f"{field} > {value}"

        if operator == "<":
            field = self._resolve_field(filter_expr[1])
            value = self._format_value_or_field(filter_expr[2])
            return f"{field} < {value}"

        if operator == ">=":
            field = self._resolve_field(filter_expr[1])
            value = self._format_value_or_field(filter_expr[2])
            return f"{field} >= {value}"

        if operator == "<=":
            field = self._resolve_field(filter_expr[1])
            value = self._format_value_or_field(filter_expr[2])
            return f"{field} <= {value}"

        if operator == "between":
            field = self._resolve_field(filter_expr[1])
            min_val = self._format_value_or_field(filter_expr[2])
            max_val = self._format_value_or_field(filter_expr[3])
            return f"{field} BETWEEN {min_val} AND {max_val}"

        if operator == "contains":
            field = self._resolve_field(filter_expr[1])
            value = filter_expr[2]
            return f"{field} LIKE '%{self._escape_like(value)}%'"

        if operator == "starts-with":
            field = self._resolve_field(filter_expr[1])
            value = filter_expr[2]
            return f"{field} LIKE '{self._escape_like(value)}%'"

        if operator == "ends-with":
            field = self._resolve_field(filter_expr[1])
            value = filter_expr[2]
            return f"{field} LIKE '%{self._escape_like(value)}'"

        if operator == "does-not-contain":
            field = self._resolve_field(filter_expr[1])
            value = filter_expr[2]
            return f"{field} NOT LIKE '%{self._escape_like(value)}%'"

        if operator == "is-null":
            field = self._resolve_field(filter_expr[1])
            return f"{field} IS NULL"

        if operator == "not-null":
            field = self._resolve_field(filter_expr[1])
            return f"{field} IS NOT NULL"

        if operator == "is-empty":
            field = self._resolve_field(filter_expr[1])
            return f"({field} IS NULL OR {field} = '')"

        if operator == "not-empty":
            field = self._resolve_field(filter_expr[1])
            return f"({field} IS NOT NULL AND {field} != '')"

        # Handle "inside" (geo)
        if operator == "inside":
            return "1=1"  # Skip geo filters for now

        # Time filters
        if operator in ["time-interval", "relative-datetime"]:
            # Complex time handling - simplified
            return "1=1"

        # Fallback
        return "1=1"

    def _is_field_reference(self, value: Any) -> bool:
        """Check if a value is a field reference."""
        return (isinstance(value, list) and
                len(value) >= 2 and
                value[0] == "field")

    def _format_value_or_field(self, value: Any) -> str:
        """Format a value for SQL, resolving field references."""
        # Check if it's a field reference first
        if self._is_field_reference(value):
            return self._resolve_field(value)
        return self._format_value(value)

    def _format_value(self, value: Any) -> str:
        """Format a value for SQL."""
        if value is None:
            return "NULL"
        if isinstance(value, bool):
            return "TRUE" if value else "FALSE"
        if isinstance(value, (int, float)):
            return str(value)
        if isinstance(value, str):
            # Escape single quotes
            escaped = value.replace("'", "''")
            return f"'{escaped}'"
        if isinstance(value, list):
            # Check if it's a field reference
            if self._is_field_reference(value):
                return self._resolve_field(value)
            # Handle arrays (e.g., for IN clauses)
            formatted = [self._format_value(v) for v in value]
            return f"({', '.join(formatted)})"
        return f"'{str(value)}'"

    def _escape_like(self, value: str) -> str:
        """Escape special characters for LIKE patterns."""
        return value.replace("'", "''").replace("%", "\\%").replace("_", "\\_")

    def _build_group_by(self, breakouts: List, aggregations: List) -> str:
        """Build GROUP BY clause."""
        if not breakouts and not aggregations:
            return ""

        if not breakouts:
            return ""

        group_by_parts = [self._resolve_field(b) for b in breakouts]
        return ", ".join(group_by_parts)

    def _build_order_by(self, order_by: List) -> str:
        """Build ORDER BY clause."""
        if not order_by:
            return ""

        order_parts = []
        for order in order_by:
            if isinstance(order, list) and len(order) >= 2:
                direction = order[0]  # "asc" or "desc"
                field = order[1]

                resolved_field = self._resolve_field(field)
                dir_sql = "ASC" if direction == "asc" else "DESC"
                order_parts.append(f"{resolved_field} {dir_sql}")

        return ", ".join(order_parts)

    def _build_limit(self, limit: Optional[int]) -> str:
        """Build LIMIT clause."""
        if limit is None:
            return ""
        return f"LIMIT {limit}"


def mbql_to_sql(
    mbql_query: Dict[str, Any],
    table_metadata: Dict[int, Dict[str, Any]] = None,
    include_limit: bool = False
) -> str:
    """
    Convert MBQL query to SQL.

    Args:
        mbql_query: MBQL query object
        table_metadata: Optional table metadata for field name resolution
        include_limit: Whether to include LIMIT clause

    Returns:
        SQL query string
    """
    converter = MBQLToSQLConverter(table_metadata)
    return converter.convert(mbql_query, include_limit)
