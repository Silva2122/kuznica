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

const header = document.querySelector('.top')
const onScroll = () => header.classList.toggle('scrolled', scrollY > 24)
addEventListener('scroll', onScroll, { passive: true })
onScroll()

const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
}), { rootMargin: '0px 0px -8% 0px' })
document.querySelectorAll('.how > div, .feature, .card, .prompt, .facts, .shots figure').forEach((el, i) => {
  el.classList.add('reveal')
  el.style.transitionDelay = `${(i % 3) * 80}ms`
  io.observe(el)
})

document.querySelectorAll('.expand').forEach((btn) => {
  btn.addEventListener('click', () => {
    const body = btn.closest('.prompt').querySelector('.prompt-body')
    const open = body.classList.toggle('open')
    btn.textContent = open ? 'Свернуть' : 'Показать целиком'
    if (!open) body.closest('.prompt').scrollIntoView({ block: 'start' })
  })
})

// На телефоне и планшете демо не открывается — честно говорим об этом прямо на кнопке.
if (!isDesktop()) document.querySelectorAll('.demo-btn').forEach((a) => {
  a.querySelector('.btn-t').textContent = 'Демо — только на компьютере'
  a.querySelector('.btn-s').textContent = ''
  a.classList.add('off')
})
