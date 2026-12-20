<script setup lang="ts">
import { errorMessage } from '@/composables/useAsync'
import { useToast } from '@/composables/useToast'
import { useCustomersStore } from '@/stores/customers'
import type { Customer } from '@/types'
import { maskPhone } from '@/utils/stats'

const customers = useCustomersStore()
const { show } = useToast()

onMounted(() => customers.load())

const keyword = ref('')
const list = computed(() => {
  const k = keyword.value.trim()
  const items = k
    ? customers.items.filter((c) => [c.name, c.location, c.note].some((v) => v.includes(k)))
    : customers.items
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'))
})

/* 電話預設遮罩，點了才顯示，避免旁人看到 */
const revealed = ref(new Set<string>())
const toggleReveal = (id: string) => {
  const next = new Set(revealed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  revealed.value = next
}

/* 新增／編輯 */
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const editingId = ref<string | null>(null)
const form = ref<Omit<Customer, 'id'>>({ name: '', phone: '', location: '', note: '' })
const saving = ref(false)
const formError = ref<string | null>(null)

const openForm = (customer?: Customer) => {
  editingId.value = customer?.id ?? null
  form.value = customer
    ? { name: customer.name, phone: customer.phone, location: customer.location, note: customer.note }
    : { name: '', phone: '', location: '', note: '' }
  formError.value = null
  dialog.value?.showModal()
}

const validate = (): string | null => {
  if (!form.value.name.trim()) return '請填寫客人稱呼'
  if (form.value.phone && !/^[\d\s+-]{6,20}$/.test(form.value.phone)) return '電話只能有數字、空白、+ 或 -'
  return null
}

const save = async () => {
  formError.value = validate()
  if (formError.value) return
  saving.value = true
  try {
    await customers.save(
      {
        name: form.value.name.trim(),
        phone: form.value.phone.trim(),
        location: form.value.location.trim(),
        note: form.value.note.trim(),
      },
      editingId.value ?? undefined,
    )
    dialog.value?.close()
    show('已儲存', 'success')
  } catch (e) {
    formError.value = errorMessage(e)
  } finally {
    saving.value = false
  }
}

const remove = async (customer: Customer) => {
  if (!confirm(`刪除客人「${customer.name}」？（過去的訂單會保留）`)) return
  try {
    await customers.remove(customer.id)
    show('已刪除', 'success')
  } catch (e) {
    show(errorMessage(e), 'error')
  }
}
</script>

<template>
  <AppPage title="客戶管理">
    <template #actions>
      <button type="button" class="btn btn-primary min-h-11 px-4" @click="openForm()">
        <i-tabler-plus class="size-5" />
        新增
      </button>
    </template>

    <label class="relative mb-4 block">
      <span class="sr-only">搜尋客人</span>
      <i-tabler-search class="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
      <input v-model="keyword" class="field pl-11" placeholder="搜尋稱呼、地點" />
    </label>

    <StateView
      :loading="customers.loading && !customers.items.length"
      :error="customers.error"
      :empty="!list.length"
      :empty-text="keyword ? '找不到符合的客人' : '還沒有客人，記單時填寫客人稱呼會自動建立'"
      @retry="customers.load"
    >
      <template v-if="!keyword" #empty-action>
        <button type="button" class="btn btn-primary" @click="openForm()">
          <i-tabler-plus class="size-5" />
          新增第一位客人
        </button>
      </template>
      <ul class="space-y-2">
        <li v-for="c in list" :key="c.id" class="card flex gap-3 p-4">
          <div class="min-w-0 flex-1 space-y-1">
            <p class="text-lg font-bold">{{ c.name }}</p>
            <p v-if="c.phone" class="flex items-center gap-2 text-sm text-muted">
              <span class="tabular-nums">{{ revealed.has(c.id) ? c.phone : maskPhone(c.phone) }}</span>
              <button
                type="button"
                class="flex size-8 items-center justify-center rounded-lg hover:bg-sea-50"
                :aria-label="revealed.has(c.id) ? '隱藏電話' : '顯示電話'"
                @click="toggleReveal(c.id)"
              >
                <i-tabler-eye-off v-if="revealed.has(c.id)" class="size-4" />
                <i-tabler-eye v-else class="size-4" />
              </button>
            </p>
            <p v-if="c.location" class="flex items-center gap-1 text-sm text-muted">
              <i-tabler-map-pin class="size-4" />{{ c.location }}
            </p>
            <p v-if="c.note" class="flex items-center gap-1 text-sm text-muted">
              <i-tabler-clock class="size-4" />{{ c.note }}
            </p>
          </div>
          <div class="flex flex-col gap-1">
            <button
              type="button"
              class="flex size-10 items-center justify-center rounded-xl hover:bg-sea-50"
              aria-label="編輯"
              @click="openForm(c)"
            >
              <i-tabler-edit class="size-5" />
            </button>
            <button
              type="button"
              class="flex size-10 items-center justify-center rounded-xl text-muted hover:bg-danger-50 hover:text-danger-600"
              aria-label="刪除"
              @click="remove(c)"
            >
              <i-tabler-trash class="size-5" />
            </button>
          </div>
        </li>
      </ul>
    </StateView>

    <dialog ref="dialog" class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 backdrop:bg-ink/40">
      <form class="space-y-4 p-5" novalidate @submit.prevent="save">
        <h2 class="text-lg font-bold">{{ editingId ? '編輯客人' : '新增客人' }}</h2>
        <div>
          <label class="field-label" for="c-name">稱呼 *</label>
          <input id="c-name" v-model="form.name" class="field" maxlength="20" required />
        </div>
        <div>
          <label class="field-label" for="c-phone">電話</label>
          <input id="c-phone" v-model="form.phone" class="field" type="tel" inputmode="tel" maxlength="20" />
        </div>
        <div>
          <label class="field-label" for="c-location">送貨地點</label>
          <input
            id="c-location"
            v-model="form.location"
            class="field"
            maxlength="50"
            placeholder="例：公園旁大樓管理室"
          />
        </div>
        <div>
          <label class="field-label" for="c-note">固定備註</label>
          <input id="c-note" v-model="form.note" class="field" maxlength="100" placeholder="例：7:00 前要拿" />
        </div>
        <p v-if="formError" class="rounded-xl bg-danger-50 px-4 py-3 text-danger-600" role="alert">{{ formError }}</p>
        <div class="flex gap-2">
          <button type="button" class="btn btn-ghost flex-1" @click="dialog?.close()">取消</button>
          <button type="submit" class="btn btn-primary flex-1" :disabled="saving">
            <i-tabler-loader-2 v-if="saving" class="size-5 animate-spin" />
            儲存
          </button>
        </div>
      </form>
    </dialog>
  </AppPage>
</template>
