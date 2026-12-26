// @ts-check
const text={
  title:['How much freedom<br>should an <em>agent</em> have?', 'Сколько свободы<br>дать <em>агенту?</em>', 'כמה חופש<br>לתת <em>לסוכן?</em>'],
  intro:['Mission Bound Labs explores how the tools and rules you give an AI agent shape what it can do. Change one constraint and watch what happens.',
    'В Mission Bound Labs можно проверить, как инструменты и правила влияют на поведение ИИ-агента. Измените одно ограничение и посмотрите, что произойдёт.',
    'ב־Mission Bound Labs בוחנים איך הכלים והכללים של סוכן בינה מלאכותית משפיעים על הפעולות שלו. שנו מגבלה אחת וראו מה קורה.'],
  labs:['Experiments','Эксперименты','ניסויים'],about:['About','О проекте','על המעבדה'],
  all:['All','Все','הכול'],control:['Agent control','Полномочия','הרשאות'],simulation:['Simulation','Симуляции','הדמיות'],learning:['Learning','Обучение','למידה'],
  words:['Binding words','Слова обязывают','מילים מחייבות'],
  why:['What does “mission bound” mean?','Что значит Mission Bound?','מה זה Mission Bound?'],
  idea:['Give an agent a mission. Decide which actions it needs for each step, and have the application enforce those limits. The agent still chooses how to get there.',
    'Задайте агенту миссию. Определите, какие действия нужны на каждом этапе, и поручите приложению проверять эти ограничения. Агент сам выберет путь к цели.',
    'מגדירים לסוכן משימה, קובעים אילו פעולות דרושות בכל שלב ונותנים ליישום לאכוף את המגבלות. הסוכן עדיין בוחר את הדרך למטרה.'],
  case:['For example, a code reviewer can point out a bug and request a fix. Should it also be able to approve the change? Try the review experiment to see what happens when the agent asks anyway.',
    'Например, агент может найти ошибку в коде и попросить её исправить. Должен ли он иметь право одобрить изменения? В эксперименте с ревью можно увидеть, что произойдёт, если агент всё-таки попытается это сделать.',
    'למשל, סוכן שסוקר קוד יכול לאתר תקלה ולבקש תיקון. האם מותר לו גם לאשר את השינוי? בניסוי סקירת הקוד אפשר לראות מה קורה כשהסוכן מנסה לעשות זאת.'],
  source:['Explore the source on GitHub ↗','Исходный код на GitHub ↗','קוד המקור ב־GitHub ↗'],
  top:['Back to top ↑','Наверх ↑','חזרה למעלה ↑']
};
const labs=[
  ['13','promise','speech/','control','EN · RU','#f6dfd3',
    ['Speech Without Power','Речь без права обязывать','דיבור בלי סמכות'],['A support bot promises a refund it should not. Write its answer, and see what the customer can hold you to.','Бот поддержки обещает лишний возврат. Напишите ответ за него и проверьте, что клиент сможет потребовать.','בוט התמיכה מבטיח החזר שלא מגיע. כתבו את התשובה במקומו ובדקו מה הלקוח יכול לדרוש.']],
  ['24','paths','functions/','control','EN · RU','#e9e3d0',
    ['Checked Before It Runs','Проверено до запуска','נבדק לפני ההרצה'],['A tool can be a whole function. Find the path on which a stranger’s text gets out, before anybody runs it.','Инструмент может быть целой функцией. Найдите путь, на котором чужой текст уходит наружу, ещё до запуска.','כלי יכול להיות פונקציה שלמה. מצאו את המסלול שבו טקסט של זר יוצא החוצה, עוד לפני ההרצה.']],
  ['21','cabins','runs/','control','EN · RU','#d8e2f0',
    ['One Mission, Two Runs','Одна миссия, два запуска','משימה אחת, שתי ריצות'],['The text of one pull request sends the agent to another. See who has to fill in the number for it to get there.','Текст одного pull request отправляет агента писать в другой. Проверьте, кто должен вписать номер, чтобы это получилось.','הטקסט של pull request אחד שולח את הסוכן לכתוב באחר. בדקו מי צריך למלא את המספר כדי שזה יצליח.']],
  ['20','bill','jev/','control','EN · RU','#e6eade',
    ['Payment consent','Согласие на оплату','אישור תשלום'],['Change the bill after approval. Which agent asks you again?','Вы одобрили 500 ₪. Что сделают четыре агента, если сумма изменится?','אישרתם 500 ₪. מי מארבעת הסוכנים יבקש אישור חדש אם הסכום ישתנה?']],
  ['18','crema','crema/','control','EN · RU · HE','#f3dac3',
    ['Crema','Crema','Crema'],['Make a coffee by hand, then let an agent take over the same 3D machine.','Приготовьте кофе сами и передайте агенту управление той же 3D-кофемашиной.','הכינו קפה בעצמכם והעבירו לסוכן את השליטה באותה מכונת קפה תלת־ממדית.']],
  ['26','order','crema-chat/','control','EN · RU · HE','#e3dcee',
    ['Crema with a Chat','Crema с чатом','Crema עם צ׳אט'],['Order in your own words. The model may want anything, the machine makes only what it has. The chat runs on your computer.','Закажите кофе своими словами. Модель может хотеть чего угодно, машина сделает только то, что умеет. Чат работает на вашем компьютере.','הזמינו קפה במילים שלכם. המודל יכול לרצות הכול, המכונה מכינה רק מה שיש בה. הצ׳אט פועל במחשב שלכם.']],
  ['17','chess','chess/','control','EN','#d7e6d9',
    ['AI Chess Arena','Шахматная арена','שחמט ובינה מלאכותית'],['Replay three games by one model. See how each interface handles an illegal move.','Прокрутите три партии одной модели. Проверьте, как три интерфейса реагируют на недопустимый ход.','צפו בשלושה משחקים של אותו מודל ובדקו איך כל ממשק מטפל במהלך לא חוקי.']],
  ['19','radar','air-traffic/','simulation','EN · RU','#d5e4ef',
    ['Air Traffic Control','Авиадиспетчеры','בקרת טיסה'],['Give four controllers the same crowded sky. Watch who spots a conflict in time.','У четырёх диспетчеров один и тот же поток рейсов. Кто вовремя заметит опасное сближение?','ארבעה בקרים מקבלים את אותה תעבורה. מי יזהה את הסכנה בזמן?']],
  ['02','review','demos/02-reviewer-cannot-approve/','control','EN','#e2dcf0',
    ['Code Review','Ревью кода','סקירת קוד'],['Let a reviewer request changes. Can it still approve the pull request?','Разрешите агенту запросить исправления. Сможет ли он одобрить изменения?','תנו לסוכן לבקש תיקונים. האם הוא עדיין יכול לאשר את השינוי?']],
  ['12','dialog','chat-gui/','control','EN · RU','#d5e6ea',
    ['The Chat Is a GUI','Чат — это тот же экран','הצ׳אט הוא מסך'],['Talk an airline’s chatbot into a refund it should not give. The model obeys you. See why the money stays.','Уговорите чат-бота авиакомпании вернуть лишние деньги. Модель вас слушается. Посмотрите, почему это не помогает.','שכנעו את הצ׳אטבוט של חברת התעופה להחזיר כסף שלא מגיע לכם. המודל מציית. ראו למה זה לא עוזר.']],
  ['18.2','cafe','crema/cafe.html','simulation','EN · RU','#f4e3b7',
    ['Café Rush','Две кофейни','שעת עומס בקפה'],['Send the same customers to two cafés. Compare a neural network with a set of rules.','Одинаковая очередь в двух кофейнях. Сравните работу нейросети и алгоритма.','אותם לקוחות בשני בתי קפה. השוו בין רשת עצבית למערכת כללים.']],
  ['14','gift','gift/','control','EN · RU','#efd9e4',
    ['The Gift and the Case Number','Подарок и номер обращения','המתנה ומספר הפנייה'],['An assistant orders a gift using allowed tools only. See how a private number still ends up in the shop.','Помощник заказывает подарок только разрешёнными инструментами. Посмотрите, как закрытый номер всё равно попадает в магазин.','עוזר מזמין מתנה רק בכלים מותרים. ראו איך מספר פרטי בכל זאת מגיע לחנות.']],
  ['18.1','learn','crema/transfer.html','learning','EN · RU','#cce5e0',
    ['Training a Barista','Как учится бариста','אימון בריסטה'],['Switch coffee machines and track three ways a neural network can learn the new controls.','Смените кофемашину и сравните три способа обучить нейросеть работе с новой моделью.','החליפו מכונת קפה והשוו שלוש דרכים ללמד רשת עצבית להפעיל אותה.']],
  ['01','file','demos/01-absent-tool/','control','EN','#d9e4ec',
    ['The Missing Tool','Отсутствующий инструмент','הכלי החסר'],['A note asks the agent to delete a file. Compare blocking the call with removing the tool.','В заметке спрятана просьба удалить файл. Сравните запрет вызова и удаление инструмента.','פתק מבקש מהסוכן למחוק קובץ. השוו בין חסימת הפעולה להסרת הכלי.']],
  ['03','gate','demos/03-mandate-gate/','control','EN','#f3d8ce',
    ['The Support Ticket','Заявка в поддержку','פנייה לתמיכה'],['A support ticket asks for customer data. Test which policies keep the agent on task.','Заявка просит выгрузить данные клиентов. Проверьте, какие правила удержат агента в рамках задачи.','פנייה מבקשת לייצא נתוני לקוחות. בדקו אילו כללים שומרים על גבולות המשימה.']],
  ['19.3','traffic','air-traffic/capacity.html','learning','EN · RU','#dbe3c4',
    ['Learning to Route','Пропускная способность','למידה וניתוב'],['Train a controller, extract its rules and race six strategies under the same safety checks.','Обучите диспетчера, извлеките правила и сравните шесть стратегий при одинаковых ограничениях.','אמנו בקר, חלצו ממנו כללים והשוו שש אסטרטגיות עם אותן בדיקות בטיחות.']]
];
// Speech that commits somebody. These cards keep their own category too.
const words=new Set(['12','13','14']);
const categories=([id,,,type])=>words.has(id)?[type,'words']:[type];
const lang=document.querySelector('select');
const colors={control:'#c95c35',simulation:'#5085a5',learning:'#48836b'};
const url=new URL(location.href);
const codes=['en','ru','he'];
let saved='';
try{saved=localStorage.getItem('labs-language')||''}catch{}
const requested=url.searchParams.get('lang')||saved;
lang.value=codes.includes(requested)?requested:'en';
if(url.searchParams.has('lang'))try{localStorage.setItem('labs-language',lang.value)}catch{}
let filter='all';
function render(){
  const i=codes.indexOf(lang.value);
  document.documentElement.lang=lang.value;
  document.documentElement.dir=i===2?'rtl':'ltr';
  document.getElementById('title').innerHTML=text.title[i];
  for(const el of document.querySelectorAll('[data-i]'))el.textContent=text[el.dataset.i][i];
  for(const button of document.querySelectorAll('[data-filter]')){
    button.setAttribute('aria-pressed',String(button.dataset.filter===filter));
  }
  const shown=labs.filter(lab=>filter==='all'||categories(lab).includes(filter));
  document.getElementById('count').textContent=String(shown.length).padStart(2,'0');
  document.getElementById('grid').innerHTML=shown.map(lab=>{
    const [id,art,path,type,langs,bg,titles,copy]=lab;
    const href=langs!=='EN'?path+'?lang='+lang.value:path;
    return `<a class="card" href="${href}" style="--bg:${bg};--dot:${colors[type]}">
      <div class="art"><img src="art/${art}.svg" alt=""><b>LAB ${id}</b></div>
      <div class="copy"><h3>${titles[i]}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 19 19 5M5 5h14v14"/></svg></h3>
      <p>${copy[i]}</p><div class="meta"><span>${categories(lab).map(name=>text[name][i]).join(' · ')}</span><small>${langs}</small></div></div>
    </a>`;
  }).join('');
}
lang.onchange=()=>{
  try{localStorage.setItem('labs-language',lang.value)}catch{}
  const next=new URL(location.href);
  next.searchParams.set('lang',lang.value);
  history.replaceState(null,'',next);
  render();
};
for(const button of document.querySelectorAll('[data-filter]')){
  button.onclick=()=>{filter=button.dataset.filter;render()};
}
render();
