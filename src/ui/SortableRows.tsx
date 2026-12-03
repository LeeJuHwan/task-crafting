import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type Announcements, type DragEndEvent, type Modifier, type UniqueIdentifier } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { ReactNode } from 'react'
import { t } from '../i18n'
import { eul } from '../domain/josa'

const onlyVertical: Modifier = ({ transform }) => ({ ...transform, x: 0 })

/**
 * A vertical list reordered by dragging a handle at the start of each row.
 * Only the handle starts a drag, so clicks and text selection in the row's inputs stay normal.
 * Keyboard: focus the handle, Space to pick up, ↑↓ to move, Space to drop, Esc to cancel.
 */
export function SortableList({ ids, nameOf, onMove, children }: { ids: string[]; nameOf: (id: string) => string; onMove: (from: string, to: string) => void; children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 3 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const pos = (id: UniqueIdentifier) => ids.indexOf(String(id)) + 1
  const name = (id: UniqueIdentifier) => nameOf(String(id)) || t('이름 없음')
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('{name} 집었어요. 지금 {n}번째예요.', { name: eul(name(active.id)), n: pos(active.id) }),
    onDragOver: ({ active, over }) => (over ? t('{name} {n}번째 자리로 옮기는 중이에요.', { name: eul(name(active.id)), n: pos(over.id) }) : undefined),
    onDragEnd: ({ active, over }) => (over ? t('{name} {n}번째에 놓았어요.', { name: eul(name(active.id)), n: pos(over.id) }) : undefined),
    onDragCancel: ({ active }) => t('{name} 옮기기를 취소했어요.', { name: name(active.id) }),
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onMove(String(active.id), String(over.id))
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[onlyVertical]}
      onDragEnd={onDragEnd}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t('Space로 집고, 위아래 화살표로 옮기고, Space로 놓아요. Esc로 취소해요.') } }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  )
}

export function SortableRow({ id, className, handleLabel, children }: { id: string; className: string; handleLabel: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div ref={setNodeRef} className={`${className} sort-row ${isDragging ? 'is-dragging' : ''}`} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button type="button" ref={setActivatorNodeRef} className="drag-h" aria-label={handleLabel} title={t('끌어서 순서 바꾸기')} {...attributes} {...listeners}>
        <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
          {[3, 8, 13].map((y) => (
            <g key={y}>
              <circle cx="2.5" cy={y} r="1.4" />
              <circle cx="7.5" cy={y} r="1.4" />
            </g>
          ))}
        </svg>
      </button>
      {children}
    </div>
  )
}
