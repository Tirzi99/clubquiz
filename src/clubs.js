// الصيغة: الدوري|الاسم الإنجليزي|الاسم العربي — أضف أي نادي بسطر جديد
export const LEAGUES = { SA: "الدوري السعودي", EN: "الدوري الإنجليزي", ES: "الدوري الإسباني", IT: "الدوري الإيطالي" };
const RAW = `
SA|Al-Hilal|الهلال
SA|Al-Nassr|النصر
SA|Al-Ittihad|الاتحاد
SA|Al-Ahli Saudi|الأهلي
SA|Al-Qadsiah|القادسية
SA|Al-Shabab|الشباب
SA|Al-Ettifaq|الاتفاق
SA|Al-Taawoun|التعاون
SA|Al-Fayha|الفيحاء
SA|Al-Fateh|الفتح
SA|Al-Khaleej|الخليج
SA|Al-Raed|الرائد
SA|Al-Okhdood|الأخدود
SA|Al-Riyadh|الرياض
SA|Damac|ضمك
SA|Al-Kholood|الخلود
SA|Al-Hazem|الحزم
SA|Al-Wehda|الوحدة
EN|Manchester City|مانشستر سيتي
EN|Manchester United|مانشستر يونايتد
EN|Liverpool|ليفربول
EN|Arsenal|أرسنال
EN|Chelsea|تشيلسي
EN|Tottenham Hotspur|توتنهام
EN|Newcastle United|نيوكاسل
EN|Aston Villa|أستون فيلا
EN|West Ham United|وست هام
EN|Everton|إيفرتون
EN|Leeds United|ليدز يونايتد
EN|Leicester City|ليستر سيتي
ES|Real Madrid|ريال مدريد
ES|FC Barcelona|برشلونة
ES|Atletico Madrid|أتلتيكو مدريد
ES|Sevilla|إشبيلية
ES|Valencia|فالنسيا
ES|Villarreal|فياريال
ES|Athletic Bilbao|أتلتيك بلباو
ES|Real Sociedad|ريال سوسيداد
ES|Real Betis|ريال بيتيس
IT|Juventus|يوفنتوس
IT|AC Milan|ميلان
IT|Inter Milan|إنتر ميلان
IT|AS Roma|روما
IT|Napoli|نابولي
IT|Lazio|لاتسيو
IT|Fiorentina|فيورنتينا
IT|Atalanta|أتالانتا
`;
export const CLUBS = RAW.trim().split("\n").map(l => { const [lg, en, ar] = l.split("|"); return { id: en, lg, en, ar }; });
