<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ challengeId: string }>()
const emit = defineEmits<{ (e: 'solved'): void }>()
const flag = ref('')
const msg = ref<string | null>(null)
const duplicate = ref(false)

// Double Submit Cookie: httpOnly でない csrfToken Cookie を読み、ヘッダにも同じ値を載せる
function getCookie(name: string): string {
  return document.cookie.split('; ').find(c => c.startsWith(name + '='))?.split('=')[1] ?? ''
}

async function submit() {
  msg.value = null
  duplicate.value = false
  const res = await fetch('/api/flag/verify', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCookie('csrfToken') },
    body: JSON.stringify({ id: props.challengeId, flag: flag.value })
  })
  const data = await res.json()
  if (data.ok) {
    if (data.duplicate) {
      duplicate.value = true
      msg.value = 'この課題はすでにクリア済みです（スコアは加算されません）'
    } else {
      msg.value = 'Correct! 🎉'
      emit('solved')
    }
    flag.value = ''
  } else {
    msg.value = data.error ? `提出に失敗しました: ${data.error}` : '不正解です…'
  }
}
</script>

<template>
  <form @submit.prevent="submit" style="display:flex; gap:.5rem; align-items:center; flex-wrap:wrap">
    <input v-model="flag" placeholder="SAFE{...} または sid の値" style="flex:1; min-width:260px; padding:.5rem; border:1px solid #ccc; border-radius:8px" />
    <button type="submit" style="padding:.5rem .75rem; border:1px solid #333; border-radius:8px; background:#000; color:#fff">提出</button>
    <p v-if="msg" :style="{ color: duplicate ? '#999' : '#0a0', margin: '0 .5rem' }">{{ msg }}</p>
  </form>
</template>
