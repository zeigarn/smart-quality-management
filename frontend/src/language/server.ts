/**
 * What the server says, in Turkish. The server answers in English sentences and keeps its interface. Its codes are too
 * few to translate by: "wrong-state" alone stands for a dozen different sentences. A test compares this list with the
 * source of the server, so a new sentence is not forgotten.
 */
const sentences: Record<string, string> = {
  // Any field
  'Some fields need to be corrected.': 'Lütfen hatalı alanları düzeltin.',
  'Fill in this field.': 'Bu alanı doldurun.',
  'Enter an e-mail address, such as name@example.com.': 'ad@example.com gibi bir e-posta adresi girin.',
  'Use at most 4 decimals.': 'Virgülden sonra en fazla 4 basamak girin.',
  'A value cannot be saved. Look for unusual characters and very large numbers.':
    'Bir değer kaydedilemedi. Girdiğiniz değerlerde geçersiz karakter veya çok büyük bir sayı olup olmadığını kontrol edin.',
  'Someone else changed this record in the meantime. Load it again and repeat your change.':
    'Siz işlem yaparken başka bir kullanıcı bu kaydı değiştirdi. Kaydı yeniden yükleyip değişikliğinizi tekrar yapın.',
  'The server could not save this.': 'Kayıt işlemi başarısız oldu.',
  'The page number is out of range.': 'Geçersiz sayfa numarası.',

  // Signing in and accounts
  'Sign in to continue.': 'Devam etmek için oturum açın.',
  'Load the page again.': 'Sayfayı yeniden yükleyin.',
  'Choose your own password first.': 'Önce kendi şifrenizi belirleyin.',
  'Your role does not allow this.': 'Bu işlem için yetkiniz yok.',
  'Too many attempts. Try again in 15 minutes.': 'Çok fazla deneme yapıldı. 15 dakika sonra yeniden deneyin.',
  'The e-mail address or the password is wrong.': 'E-posta adresi veya şifre yanlış.',
  'This is not your current password.': 'Mevcut şifrenizi yanlış girdiniz.',
  'Choose a password that you have not used here before.':
    'Bu uygulamada daha önce kullanmadığınız bir şifre belirleyin.',
  'Use at least 12 characters.': 'En az 12 karakter kullanın.',
  'This is the only administrator. Appoint another one first.':
    'Sistemde başka yönetici yok. Önce başka bir kullanıcıya sistem yöneticisi rolü verin.',
  'Choose your own password on the page “Password”.': 'Kendi şifrenizi “Şifre” sayfasında değiştirin.',
  'Choose an active person with a suitable role.': 'Hesabı etkin ve bu işlem için yetkili bir kullanıcı seçin.',
  'This e-mail address already has an account.': 'Bu e-posta adresiyle kayıtlı bir hesap var.',
  'The user does not exist.': 'Kullanıcı bulunamadı.',

  // Products, plans and defect types
  'Another product already uses this code.': 'Bu kod başka bir üründe kullanılıyor.',
  'Another defect type already uses this code.': 'Bu kod başka bir hata türünde kullanılıyor.',
  'This product already has a draft plan.': 'Bu ürünün zaten bir plan taslağı var.',
  'The product does not exist.': 'Ürün bulunamadı.',
  'The inspection plan does not exist.': 'Muayene planı bulunamadı.',
  'The defect type does not exist.': 'Hata türü bulunamadı.',
  'Choose a product.': 'Bir ürün seçin.',
  'This product is no longer in use.': 'Bu ürün artık kullanımda değil.',
  'Choose a defect type.': 'Bir hata türü seçin.',
  'This defect type is no longer in use.': 'Bu hata türü artık kullanımda değil.',
  'This product has no released inspection plan yet.': 'Bu ürünün henüz yürürlükte bir muayene planı yok.',
  'Use at most 50 characteristics.': 'En çok 50 özellik ekleyin.',
  'This plan is released. Create a new revision to change it.':
    'Bu plan yürürlükte. Değiştirmek için yeni bir revizyon oluşturun.',
  'Add at least one characteristic before you release the plan.':
    'Planı yürürlüğe almadan önce en az bir özellik ekleyin.',
  'A measured value needs a unit.': 'Ölçüm birimini belirtin.',
  'Enter a lower limit, an upper limit or both.': 'Alt sınırı, üst sınırı veya her ikisini de girin.',
  'The upper limit is below the lower limit.': 'Üst sınır alt sınırdan küçük olamaz.',

  // Lots
  'Another lot already uses this number.': 'Bu numara başka bir partide kullanılıyor.',
  'The lot does not exist.': 'Parti bulunamadı.',
  'The production date is in the future.': 'Üretim tarihi bugünden sonraki bir tarih olamaz.',
  'Check the year of the production date.': 'Üretim tarihinin yılını kontrol edin.',
  'This lot is already rejected.': 'Bu parti zaten reddedilmiş.',
  'This lot is released.': 'Bu parti serbest bırakılmış.',
  'This lot is rejected.': 'Bu parti reddedilmiş.',
  'All parts were scrapped or returned, so nothing is left to release. Reject the lot.':
    'Tüm parçalar hurdaya ayrıldığı veya iade edildiği için serbest bırakılacak parça kalmadı. Partiyi reddedin.',
  'The lot has not been inspected yet.': 'Parti henüz muayene edilmedi.',
  'The last inspection rejected the lot. Unless the parts are used as they are, it has to be inspected again.':
    'Son muayene retle sonuçlandı. Parçalar için olduğu gibi kullanım kararı alınmadıysa partiyi yeniden muayene edin.',
  'The last inspection rejected the lot. Inspect it again.':
    'Son muayene retle sonuçlandı. Partiyi yeniden muayene edin.',
  'Parts were reworked after the last inspection. Inspect the lot again.':
    'Son muayeneden sonra parçalar yeniden işlendi. Partiyi yeniden muayene edin.',
  'There is no closed nonconformity with the decision to scrap or return parts.':
    'Hurdaya ayırma veya iade kararıyla kapatılmış bir uygunsuzluk yok.',
  'An inspection is still in progress.': 'Bir muayene hâlâ devam ediyor.',
  'A nonconformity is still open.': 'Bir uygunsuzluk hâlâ açık.',

  // Inspections
  'This lot is already being inspected.': 'Bu parti zaten muayene ediliyor.',
  'The inspection does not exist.': 'Muayene bulunamadı.',
  'This inspection is already finished.': 'Bu muayene daha önce tamamlanmış.',
  'Close the open nonconformity first. Then inspect the lot again.':
    'Önce açık uygunsuzluğu kapatın. Ardından partiyi yeniden muayene edin.',
  'All parts were scrapped or returned, so nothing is left to inspect. Reject the lot.':
    'Tüm parçalar hurdaya ayrıldığı veya iade edildiği için muayene edilecek parça kalmadı. Partiyi reddedin.',
  'Send at most 10000 values.': 'Tek seferde en fazla 10.000 değer gönderebilirsiniz.',
  'This characteristic is not in the plan.': 'Bu özellik planda yok.',
  'There are two values for the same sample.': 'Aynı numune için iki değer var.',
  'All values conform, so there is no nonconformity to report.':
    'Tüm değerler uygun, bildirilecek bir uygunsuzluk yok.',

  // Nonconformities
  'The nonconformity does not exist.': 'Uygunsuzluk bulunamadı.',
  'Explain why you do not approve the decision.': 'Kararı neden reddettiğinizi açıklayın.',
  'Only a manager can cancel the report of someone else.':
    'Başkasının bildirimini yalnızca bir kalite müdürü iptal edebilir.',
  'The decision is already made.': 'Karar zaten verilmiş.',
  'There is no decision waiting for approval.': 'Onay bekleyen bir karar yok.',
  'You made this decision, so someone else has to approve it.':
    'Kararı siz verdiğiniz için başka birinin onayı gerekir.',
  'Only a decision that is being carried out can be closed.':
    'Uygunsuzluk yalnızca karar uygulama aşamasındayken kapatılabilir.',
  'Only an open nonconformity can be cancelled.': 'Yalnızca açık bir uygunsuzluk iptal edilebilir.',
  'This was found by an inspection, so it needs a decision.':
    'Muayenede tespit edilen bu uygunsuzluk için karar verilmesi gerekir.',
  'This nonconformity was cancelled.': 'Bu uygunsuzluk iptal edilmiş.',

  // Corrective actions
  'The corrective action does not exist.': 'Düzeltici faaliyet bulunamadı.',
  'The task does not exist.': 'Görev bulunamadı.',
  'Choose an action.': 'Bir faaliyet seçin.',
  'This corrective action is closed. Open a new one.':
    'Bu düzeltici faaliyet kapatılmış. Yeni bir düzeltici faaliyet açın.',
  'The due date is in the past.': 'Geçmiş bir tarihi termin olarak belirleyemezsiniz.',
  'This task is assigned to someone else.': 'Bu görev başka birine atanmış.',
  'The cause can no longer be changed.': 'Kök neden artık değiştirilemez.',
  'Tasks can no longer be added.': 'Artık görev eklenemez.',
  'Record the cause before you complete a task.': 'Bir görevi tamamlamadan önce kök nedeni kaydedin.',
  'Not all tasks are completed yet.': 'Henüz tamamlanmamış görevler var.',
  'You own this action, so someone else has to verify it.':
    'Faaliyetin sorumlusu siz olduğunuz için sonucu başka birinin doğrulaması gerekir.',
  'This task is already completed.': 'Bu görev zaten tamamlanmış.',

  // Reports
  'This day is too long ago.': 'Bu tarih çok eski.',
  'The first day is after the last day.': 'Başlangıç tarihi bitiş tarihinden sonra olamaz.',
  'This day is too far away.': 'Bu tarih çok ileride.',
}

/** Sentences with a number or a name in them. */
const patterns: [RegExp, (...parts: string[]) => string][] = [
  [/^Use at most (\d+) characters\.$/, (n) => `En çok ${n} karakter kullanın.`],
  [/^Enter (\d+) or more\.$/, (n) => `${n} veya daha büyük bir sayı girin.`],
  [/^Enter (\d+) or less\.$/, (n) => `${n} veya daha küçük bir sayı girin.`],
  [/^The lot has only (\d+) parts\.$/, (n) => `Partide yalnızca ${n} parça var.`],
  [/^(.+) has only (\d+) samples\.$/, (name, n) => `${name} için yalnızca ${n} numune var.`],
  [/^(.+) has more decimals than stated\.$/, (name) => `${name} için belirtilenden fazla ondalık basamak girildi.`],
  [
    /^(\d+) samples do not conform, so at least \d+ parts are affected\.$/,
    (n) => `${n} numune uygun değil. Etkilenen parça sayısı en az ${n} olmalı.`,
  ],
  [/^(.+) needs a number\.$/, (name) => `${name} için sayısal bir değer girin.`],
  [/^(.+) needs yes or no\.$/, (name) => `${name} için “Evet” veya “Hayır” seçin.`],
  [/^(\d+) of (\d+) values are missing\.$/, (n, all) => `Toplam ${all} değerden ${n} tanesi eksik.`],
  [
    /^(\d+) values do not conform\. Describe the nonconformity\.$/,
    (n) => `${n} değer uygun değil. Uygunsuzluğu açıklayın.`,
  ],
  [
    /^(\d+) saved values do not conform\. Complete the inspection, so that they get a decision\.$/,
    (n) => `Kaydedilen ${n} değer uygun değil. Uygunsuzluk hakkında karar verilebilmesi için muayeneyi tamamlayın.`,
  ],
  [
    /^(\d+) parts of this lot were already scrapped or returned\. Say how many of these (\d+) are among them\.$/,
    (gone, n) =>
      `Bu partiden daha önce ${gone} parça hurdaya ayrıldı veya iade edildi. Bu uygunsuzluktan etkilenen ${n} parçadan kaçının daha önce çıkarıldığını belirtin.`,
  ],
  [
    /^With (\d+) of (\d+) parts removed, this can only be (\d+)\.$/,
    (gone, all, n) => `Toplam ${all} parçadan ${gone} tanesi çıkarıldığı için bu alana yalnızca ${n} girebilirsiniz.`,
  ],
  [
    /^With (\d+) of (\d+) parts removed, this is a number from (\d+) to (\d+)\.$/,
    (gone, all, from, to) =>
      `Toplam ${all} parçadan ${gone} tanesi çıkarıldığı için ${from} ile ${to} arasında bir sayı girin.`,
  ],
]

/** A sentence that is not known stays as it came. It still says more than a general message. */
export function serverInTurkish(text: string) {
  if (Object.hasOwn(sentences, text)) return sentences[text] ?? text
  for (const [pattern, say] of patterns) {
    const match = pattern.exec(text)
    if (match) return say(...match.slice(1))
  }
  return text
}
