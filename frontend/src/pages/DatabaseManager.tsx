import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Database,
  RefreshCw,
  Trash2,
  ChevronRight,
  ChevronDown,
  Table,
  X,
  Server,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Layers,
  MoreVertical,
  Settings,
  Eye,
  Link2,
} from 'lucide-react'
import clsx from 'clsx'
import { metabaseService } from '../services/metabaseService'
import { DeleteConfirmDialog } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import {
  ListPageLayout,
  ListPageToolbar,
  ListPageSkeleton,
  type StatItem,
} from '../components/composite/ListPageLayout'

const DATABASE_ENGINES = [
  { value: 'postgres', label: 'PostgreSQL', icon: '🐘' },
  { value: 'mysql', label: 'MySQL', icon: '🐬' },
  { value: 'sqlserver', label: 'SQL Server', icon: '📊' },
  { value: 'mongo', label: 'MongoDB', icon: '🍃' },
  { value: 'bigquery-cloud-sdk', label: 'BigQuery', icon: '☁️' },
  { value: 'redshift', label: 'Amazon Redshift', icon: '🔴' },
  { value: 'snowflake', label: 'Snowflake', icon: '❄️' },
]

const ENGINE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  postgres: { bg: 'bg-blue-100', text: 'text-blue-600', border: 'border-blue-200' },
  mysql: { bg: 'bg-orange-100', text: 'text-orange-600', border: 'border-orange-200' },
  sqlserver: { bg: 'bg-red-100', text: 'text-red-600', border: 'border-red-200' },
  mongo: { bg: 'bg-green-100', text: 'text-green-600', border: 'border-green-200' },
  'bigquery-cloud-sdk': { bg: 'bg-indigo-100', text: 'text-indigo-600', border: 'border-indigo-200' },
  redshift: { bg: 'bg-rose-100', text: 'text-rose-600', border: 'border-rose-200' },
  snowflake: { bg: 'bg-cyan-100', text: 'text-cyan-600', border: 'border-cyan-200' },
}

interface DatabaseItem {
  id: number
  name: string
  engine: string
  tables?: unknown[]
}

interface DatabaseCardProps {
  db: DatabaseItem
  isExpanded: boolean
  onToggleExpand: () => void
  onSync: () => void
  onDelete: () => void
  isSyncing: boolean
  menuOpenId: number | null
  setMenuOpenId: (id: number | null) => void
  expandedMetadata: { tables: Array<{ id: number; name: string; display_name?: string; fields?: unknown[] }> } | undefined
}

function DatabaseCard({
  db,
  isExpanded,
  onToggleExpand,
  onSync,
  onDelete,
  isSyncing,
  menuOpenId,
  setMenuOpenId,
  expandedMetadata,
}: DatabaseCardProps) {
  const engineColors = ENGINE_COLORS[db.engine] || ENGINE_COLORS.postgres

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden hover:shadow-lg hover:shadow-indigo-100 transition-all duration-200">
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-50"
        onClick={onToggleExpand}
      >
        <div className="flex items-center gap-4">
          <button className="p-1 hover:bg-slate-100 rounded-lg transition-colors">
            {isExpanded ? (
              <ChevronDown className="w-5 h-5 text-slate-400" />
            ) : (
              <ChevronRight className="w-5 h-5 text-slate-400" />
            )}
          </button>
          <div className={clsx(
            'flex items-center justify-center w-12 h-12 rounded-xl',
            engineColors.bg
          )}>
            <Database className={clsx('w-6 h-6', engineColors.text)} />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">{db.name}</h3>
            <div className="flex items-center gap-3 mt-1">
              <span className={clsx(
                'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                engineColors.bg, engineColors.text
              )}>
                {DATABASE_ENGINES.find((e) => e.value === db.engine)?.label || db.engine}
              </span>
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Connected
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onSync()
            }}
            className="flex items-center gap-2 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            title="Sync schema"
          >
            <RefreshCw
              className={clsx(
                'w-4 h-4',
                isSyncing && 'animate-spin'
              )}
            />
            <span className="hidden sm:inline">Sync</span>
          </button>

          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpenId(menuOpenId === db.id ? null : db.id)
              }}
              className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <MoreVertical className="w-5 h-5 text-slate-400" />
            </button>

            {menuOpenId === db.id && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={(e) => {
                    e.stopPropagation()
                    setMenuOpenId(null)
                  }}
                />
                <div className="absolute right-0 mt-1 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-20">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleExpand()
                      setMenuOpenId(null)
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="w-4 h-4" />
                    View Tables
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onSync()
                      setMenuOpenId(null)
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Sync Schema
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuOpenId(null)
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="w-4 h-4" />
                    Settings
                  </button>
                  <div className="border-t border-slate-100 my-1" />
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete()
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Connection
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Expanded view with tables */}
      {isExpanded && expandedMetadata && (
        <div className="border-t border-slate-200 p-4 bg-slate-50">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-slate-500" />
              Tables ({expandedMetadata.tables.length})
            </h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {expandedMetadata.tables.map((table) => (
              <div
                key={table.id}
                className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center group-hover:bg-indigo-100 transition-colors">
                  <Table className="w-5 h-5 text-slate-500 group-hover:text-indigo-600 transition-colors" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-slate-900 truncate block">
                    {table.display_name || table.name}
                  </span>
                  <span className="text-xs text-slate-500">
                    {table.fields?.length || 0} columns
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function DatabaseManager() {
  const queryClient = useQueryClient()
  const toast = useToast()

  const [isAddingDb, setIsAddingDb] = useState(false)
  const [expandedDb, setExpandedDb] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DatabaseItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [newDb, setNewDb] = useState({
    name: '',
    engine: 'postgres',
    host: '',
    port: '5432',
    dbname: '',
    user: '',
    password: '',
  })

  const { data: databases = [], isLoading } = useQuery({
    queryKey: ['metabase-databases'],
    queryFn: metabaseService.listDatabases,
  })

  const { data: expandedMetadata } = useQuery({
    queryKey: ['metabase-database-metadata', expandedDb],
    queryFn: () => metabaseService.getDatabaseMetadata(expandedDb!),
    enabled: !!expandedDb,
  })

  const createMutation = useMutation({
    mutationFn: metabaseService.createDatabase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['metabase-databases'] })
      toast.success('Database connected', 'Your database connection has been established')
      setIsAddingDb(false)
      setNewDb({
        name: '',
        engine: 'postgres',
        host: '',
        port: '5432',
        dbname: '',
        user: '',
        password: '',
      })
    },
    onError: () => {
      toast.error('Connection failed', 'Failed to connect to the database')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: metabaseService.deleteDatabase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['metabase-databases'] })
      toast.success('Connection deleted', 'The database connection has been removed')
      setDeleteTarget(null)
      setIsDeleting(false)
    },
    onError: () => {
      toast.error('Failed to delete', 'Could not delete the database connection')
      setIsDeleting(false)
    },
  })

  const syncMutation = useMutation({
    mutationFn: metabaseService.syncDatabase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['metabase-databases'] })
      toast.success('Schema synced', 'Database schema has been refreshed')
    },
    onError: () => {
      toast.error('Sync failed', 'Failed to sync database schema')
    },
  })

  // Delete confirmation handlers
  const handleDelete = (db: DatabaseItem) => {
    setDeleteTarget(db)
    setMenuOpenId(null)
  }

  const confirmDelete = () => {
    if (deleteTarget) {
      setIsDeleting(true)
      deleteMutation.mutate(deleteTarget.id)
    }
  }

  const handleCreateDatabase = () => {
    createMutation.mutate({
      name: newDb.name,
      engine: newDb.engine,
      details: {
        host: newDb.host,
        port: parseInt(newDb.port, 10),
        dbname: newDb.dbname,
        user: newDb.user,
        password: newDb.password,
      },
    })
  }

  const filteredDatabases = databases.filter((db) =>
    db.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  // Stats
  const totalDatabases = databases.length
  const totalTables = databases.reduce((acc, db) => acc + (db.tables?.length || 0), 0)

  const stats: StatItem[] = [
    { icon: <Server className="w-5 h-5" />, label: 'Databases', value: totalDatabases, color: 'indigo' },
    { icon: <Table className="w-5 h-5" />, label: 'Tables', value: totalTables, color: 'violet' },
    { icon: <CheckCircle2 className="w-5 h-5" />, label: 'Connected', value: totalDatabases, color: 'emerald' },
    { icon: <HardDrive className="w-5 h-5" />, label: 'Storage', value: '-', color: 'blue' },
  ]

  // Toolbar component
  const toolbar = (
    <ListPageToolbar
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search databases..."
      focusColor="indigo"
    />
  )

  // Empty state
  const emptyState = (
    <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
      <div className="w-16 h-16 bg-indigo-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
        <Database className="w-8 h-8 text-indigo-600" />
      </div>
      <h3 className="text-xl font-semibold text-slate-900 mb-2">
        {searchQuery ? 'No databases found' : 'No databases connected'}
      </h3>
      <p className="text-slate-500 mb-6 max-w-sm mx-auto">
        {searchQuery
          ? 'Try adjusting your search query'
          : 'Connect your first database to start analyzing data'}
      </p>
      {!searchQuery && (
        <button
          onClick={() => setIsAddingDb(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-xl hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Add Database
        </button>
      )}
    </div>
  )

  return (
    <>
      <ListPageLayout
        theme="databases"
        title="Database Connections"
        description="Connect and manage your data sources. Add databases to start analyzing your data."
        icon={<Database className="w-6 h-6" />}
        primaryAction={{
          label: 'Add Database',
          icon: <Plus className="w-5 h-5" />,
          onClick: () => setIsAddingDb(true),
        }}
        stats={stats}
        toolbar={toolbar}
      >
        {isLoading ? (
          <ListPageSkeleton viewMode="list" count={4} />
        ) : filteredDatabases.length === 0 ? (
          emptyState
        ) : (
          <div className="space-y-4">
            {filteredDatabases.map((db) => (
              <DatabaseCard
                key={db.id}
                db={db}
                isExpanded={expandedDb === db.id}
                onToggleExpand={() => setExpandedDb(expandedDb === db.id ? null : db.id)}
                onSync={() => syncMutation.mutate(db.id)}
                onDelete={() => handleDelete(db)}
                isSyncing={syncMutation.isPending}
                menuOpenId={menuOpenId}
                setMenuOpenId={setMenuOpenId}
                expandedMetadata={expandedDb === db.id ? expandedMetadata : undefined}
              />
            ))}
          </div>
        )}
      </ListPageLayout>

      {/* Add database modal */}
      {isAddingDb && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setIsAddingDb(false)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-100 rounded-xl">
                    <Database className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Add Database Connection</h2>
                    <p className="text-sm text-slate-500">Connect a new data source</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsAddingDb(false)}
                  className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  value={newDb.name}
                  onChange={(e) => setNewDb({ ...newDb, name: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition-all"
                  placeholder="My Database"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Database Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {DATABASE_ENGINES.slice(0, 4).map((engine) => (
                    <button
                      key={engine.value}
                      onClick={() => setNewDb({ ...newDb, engine: engine.value })}
                      className={clsx(
                        'flex items-center gap-2 p-3 rounded-xl border-2 text-sm font-medium transition-all',
                        newDb.engine === engine.value
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 hover:border-slate-300 text-slate-700'
                      )}
                    >
                      <span className="text-lg">{engine.icon}</span>
                      {engine.label}
                    </button>
                  ))}
                </div>
                <select
                  value={newDb.engine}
                  onChange={(e) => setNewDb({ ...newDb, engine: e.target.value })}
                  className="w-full mt-2 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition-all"
                >
                  {DATABASE_ENGINES.map((engine) => (
                    <option key={engine.value} value={engine.value}>
                      {engine.icon} {engine.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Host</label>
                  <input
                    type="text"
                    value={newDb.host}
                    onChange={(e) => setNewDb({ ...newDb, host: e.target.value })}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition-all"
                    placeholder="localhost"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Port</label>
                  <input
                    type="text"
                    value={newDb.port}
                    onChange={(e) => setNewDb({ ...newDb, port: e.target.value })}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition-all"
                    placeholder="5432"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Database Name
                </label>
                <input
                  type="text"
                  value={newDb.dbname}
                  onChange={(e) => setNewDb({ ...newDb, dbname: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition-all"
                  placeholder="mydb"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Username</label>
                <input
                  type="text"
                  value={newDb.user}
                  onChange={(e) => setNewDb({ ...newDb, user: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition-all"
                  placeholder="postgres"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                <input
                  type="password"
                  value={newDb.password}
                  onChange={(e) => setNewDb({ ...newDb, password: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition-all"
                  placeholder="••••••••"
                />
              </div>

              {createMutation.isError && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  Failed to connect: {(createMutation.error as Error)?.message || 'Unknown error'}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
              <button
                onClick={() => setIsAddingDb(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateDatabase}
                disabled={createMutation.isPending || !newDb.name || !newDb.host || !newDb.dbname}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {createMutation.isPending ? (
                  <>
                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                      />
                    </svg>
                    Connecting...
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    Connect Database
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        itemName={deleteTarget?.name}
        itemType="database connection"
        isLoading={isDeleting}
      />
    </>
  )
}
