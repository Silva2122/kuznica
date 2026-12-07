document.querySelectorAll('.prompt .copy').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const text = btn.closest('.prompt').querySelector('textarea').value
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const t = Object.assign(document.createElement('textarea'), { value: text })
      document.body.append(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    btn.textContent = 'Скопировано'
    btn.classList.add('done')
    setTimeout(() => { btn.textContent = 'Скопировать'; btn.classList.remove('done') }, 1800)
  })
})
