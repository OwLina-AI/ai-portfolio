(() => {
  const config = window.OWLINA_SUPABASE;
  const showBootError = (message) => {
    const target = document.querySelector('#login-error');
    if (target) target.textContent = message;
  };
  if (!window.supabase?.createClient) {
    showBootError('Не вдалося завантажити модуль Supabase. Оновіть сторінку або відкрийте її в Chrome.');
    return;
  }
  if (!config?.url || !config?.publishableKey) {
    showBootError('Не знайдено налаштування підключення до Supabase.');
    return;
  }
  const client = window.supabase.createClient(config.url, config.publishableKey);
  const $ = (selector) => document.querySelector(selector);
  const state = { view: 'projects', projects: [], assets: [], projectMedia: [], gallery: [], query: '', listOrder: 'newest' };
  const titles = { projects: 'Проєкти', static: 'AI Static Creatives', video: 'AI Video', media: 'Медіатека' };
  const featuredLabels = { projects: 'На головній', static: 'На головній', video: 'На головній' };
  const projectToolPresets = [
    'GPT Image 2.5', 'GPT Image 2.6', 'Nano Banana Pro', 'Nano Banana 2.1',
    'Seedream 5.0', 'Seedream 5.5', 'Seedance 2.0', 'Seedance 2.5',
    'Kling', 'Photoshop', 'Canva'
  ];
  const portfolioCategories = window.OWLINA_CATEGORIES || [];

  const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[ch]));
  const fileName = (url = '') => decodeURIComponent(url.split('/').pop() || url).replace(/\?.*$/, '');
  const categoryOptions = (name, selected = []) => portfolioCategories.map(([id, label]) =>
    `<label><input type="checkbox" name="${name}" value="${id}" ${selected.includes(id) ? 'checked' : ''}>${label}</label>`
  ).join('');
  const posterFor = (asset) => {
    if (!asset) return '';
    if (asset.media_type === 'image') return asset.source_url;
    if (asset.poster_url) return asset.poster_url;
    return asset.source_url.replace('/video/upload/', '/video/upload/so_0,f_jpg,q_auto,w_600/').replace(/\.[^.?#]+(?:\?.*)?$/, '.jpg');
  };
  const uploadToCloudinary = (file, onProgress = () => {}) => new Promise((resolve, reject) => {
    const cloudinary = config.cloudinary || {};
    const isVideo = file.type.startsWith('video/');
    const maxSizeMb = isVideo ? 200 : 25;
    if (file.size > maxSizeMb * 1024 * 1024) {
      reject(new Error(`Файл завеликий. Максимум: ${maxSizeMb} МБ для ${isVideo ? 'відео' : 'зображення'}.`));
      return;
    }
    if (!cloudinary.cloudName || !cloudinary.uploadPreset) {
      reject(new Error('Спочатку потрібно підключити Cloudinary Upload Preset.'));
      return;
    }
    const request = new XMLHttpRequest();
    request.open('POST', `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/auto/upload`);
    request.upload.addEventListener('progress', event => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    request.addEventListener('load', () => {
      let result;
      try { result = JSON.parse(request.responseText); }
      catch { reject(new Error('Cloudinary повернув невідому відповідь.')); return; }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(result.error?.message || 'Не вдалося завантажити файл у Cloudinary.'));
        return;
      }
      resolve(result);
    });
    request.addEventListener('error', () => reject(new Error('Не вдалося підключитися до Cloudinary.')));
    const body = new FormData();
    body.append('file', file);
    body.append('upload_preset', cloudinary.uploadPreset);
    request.send(body);
  });

  async function saveUploadedAsset(upload, title) {
    const payload = {
      source_url: upload.secure_url,
      media_type: upload.resource_type === 'video' ? 'video' : 'image',
      cloudinary_public_id: upload.public_id || null,
      original_filename: upload.original_filename || null,
      width: upload.width || null,
      height: upload.height || null,
      duration_seconds: upload.duration || null,
      alt_ua: title,
      alt_en: title,
      archived: false,
      public_visible: true
    };
    const { data, error } = await client.from('media_assets').upsert(payload, { onConflict: 'source_url' }).select().single();
    if (error) throw error;
    return data;
  }
  const assetMap = () => new Map(state.assets.map(item => [item.id, item]));
  async function saveVideoPoster(assetId, file, reset, onProgress) {
    if (!file?.size && !reset) return;
    if (file?.size && !file.type.startsWith('image/')) throw new Error('Для обкладинки оберіть зображення.');
    const posterUrl = file?.size ? (await uploadToCloudinary(file, onProgress)).secure_url : null;
    const { error } = await client.from('media_assets').update({ poster_url: posterUrl }).eq('id', assetId);
    if (error) throw error;
  }
  function videoPosterField(hasPoster = false) {
    return `<label class="upload-zone" data-dropzone>Обкладинка відео <small>необов'язково</small>
      <small>Перетягніть фото або виберіть файл.</small><input name="video_poster" type="file" accept="image/*">
    </label>${hasPoster ? '<div class="check-row"><label><input name="reset_video_poster" type="checkbox"> Повернути автоматичну обкладинку</label></div>' : ''}`;
  }
  const showToast = (message, error = false) => {
    const toast = $('#toast');
    toast.textContent = message;
    toast.className = `toast show${error ? ' error' : ''}`;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.className = 'toast', 2800);
  };
  const setStatus = (message) => { $('#status-line').textContent = message; };
  const refreshIcons = () => window.lucide?.createIcons();

  async function ensureAdmin(user) {
    const { data, error } = await client.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error || !data) throw new Error('Цей акаунт не має доступу до панелі керування.');
  }

  async function showAdmin(user) {
    await ensureAdmin(user);
    $('#login-view').hidden = true;
    $('#admin-view').hidden = false;
    await loadData();
  }

  async function loadData() {
    setStatus('Завантаження даних...');
    const [projects, assets, projectMedia, gallery] = await Promise.all([
      client.from('projects').select('*').order('sort_order'),
      client.from('media_assets').select('*').order('created_at', { ascending: false }),
      client.from('project_media').select('*').order('sort_order'),
      client.from('gallery_items').select('*').order('sort_order')
    ]);
    const failure = [projects, assets, projectMedia, gallery].find(result => result.error);
    if (failure) throw failure.error;
    state.projects = projects.data || [];
    state.assets = assets.data || [];
    state.projectMedia = projectMedia.data || [];
    state.gallery = gallery.data || [];
    render();
  }

  function ordered(items) {
    return [...items].sort(state.listOrder === 'site'
      ? (a, b) => a.sort_order - b.sort_order
      : (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.sort_order - a.sort_order);
  }

  function filtered(items, getText) {
    const query = state.query.trim().toLocaleLowerCase();
    return query ? items.filter(item => getText(item).toLocaleLowerCase().includes(query)) : items;
  }

  function render() {
    $('#view-title').textContent = titles[state.view];
    $('#add-btn').hidden = state.view === 'media';
    $('#list-order').hidden = state.view === 'media';
    $('#content').classList.toggle('site-order', state.listOrder === 'site');
    const addLabel = state.view === 'projects' ? 'Новий проєкт' : 'Додати';
    $('#add-btn span').textContent = addLabel;
    $('#add-btn').setAttribute('aria-label', addLabel);
    if (state.view === 'projects') renderProjects();
    else if (state.view === 'media') renderMedia();
    else renderGallery(state.view);
    refreshIcons();
  }

  function renderProjects() {
    const assets = assetMap();
    const items = filtered(ordered(state.projects), item => `${item.name_ua} ${item.name_en} ${item.description_ua}`);
    setStatus(`${items.length} із ${state.projects.length} проєктів`);
    $('#content').innerHTML = items.length ? `<div class="data-list">${items.map(project => {
      const cover = assets.get(project.cover_asset_id);
      const mediaCount = state.projectMedia.filter(item => item.project_id === project.id).length;
      return `<article class="data-row" data-id="${project.id}">
        <img class="thumb" src="${escapeHtml(posterFor(cover))}" alt="">
        <div class="row-main"><strong>${escapeHtml(project.name_ua)}</strong><small>${mediaCount} матеріалів · ${escapeHtml(project.id)}</small></div>
        <span class="badge ${project.published ? 'live' : ''}">${project.published ? 'Опубліковано' : 'Приховано'}</span>
        <span class="badge hide-tablet">${project.featured ? featuredLabels.projects : 'Повний список'}</span>
        <div class="row-actions">
          <button data-action="move-up" title="Вище"><i data-lucide="arrow-up"></i></button>
          <button data-action="move-down" title="Нижче"><i data-lucide="arrow-down"></i></button>
          <button data-action="edit-project" title="Редагувати"><i data-lucide="pencil"></i></button>
        </div>
      </article>`;
    }).join('')}</div>` : emptyState('Проєкти не знайдено');
  }

  function renderGallery(type) {
    const assets = assetMap();
    const all = ordered(state.gallery.filter(item => item.gallery_type === type));
    const items = filtered(all, item => `${item.title_ua} ${item.title_en} ${(item.categories || []).join(' ')}`);
    setStatus(`${items.length} із ${all.length} робіт · зірочкою позначені роботи на головній`);
    $('#content').innerHTML = items.length ? `<div class="media-grid">${items.map(item => {
      const asset = assets.get(item.asset_id);
      return `<article class="media-card ${item.published ? '' : 'is-hidden'}" data-id="${item.id}">
        <div class="media-preview"><img src="${escapeHtml(posterFor(asset))}" alt="" loading="lazy"></div>
        <div class="media-body">
          <strong>${escapeHtml(item.title_ua || fileName(asset?.source_url))}</strong>
          <div class="media-meta"><span class="badge ${item.published ? 'live' : ''}">${item.published ? 'Видима' : 'Прихована'}</span>${item.featured ? '<span class="badge live">Головна</span>' : ''}</div>
          <div class="media-actions">
            <button data-action="move-up" title="Вище"><i data-lucide="arrow-up"></i></button>
            <button data-action="move-down" title="Нижче"><i data-lucide="arrow-down"></i></button>
            <button class="icon-only" data-action="edit-gallery" title="Редагувати"><i data-lucide="pencil"></i></button>
            <button class="icon-only" data-action="remove-gallery" title="Прибрати з розділу"><i data-lucide="trash-2"></i></button>
          </div>
        </div>
      </article>`;
    }).join('')}</div>` : emptyState('У цьому розділі поки немає робіт');
  }

  function renderMedia() {
    const usage = new Map();
    for (const item of state.projectMedia) usage.set(item.asset_id, (usage.get(item.asset_id) || 0) + 1);
    for (const item of state.gallery) usage.set(item.asset_id, (usage.get(item.asset_id) || 0) + 1);
    for (const project of state.projects) if (project.cover_asset_id) usage.set(project.cover_asset_id, (usage.get(project.cover_asset_id) || 0) + 1);
    const items = filtered(state.assets, item => `${fileName(item.source_url)} ${item.alt_ua} ${item.media_type}`);
    setStatus(`${items.length} унікальних файлів · архівування не видаляє файл із Cloudinary`);
    $('#content').innerHTML = items.length ? `<div class="data-list">${items.map(asset => `<article class="data-row" data-id="${asset.id}">
      <img class="thumb" src="${escapeHtml(posterFor(asset))}" alt="" loading="lazy">
      <div class="row-main"><strong>${escapeHtml(fileName(asset.source_url))}</strong><small>${escapeHtml(asset.alt_ua || 'Без опису')}</small></div>
      <span class="badge ${asset.archived ? '' : 'live'}">${asset.media_type}</span>
      <span class="badge hide-mobile">${usage.get(asset.id) || 0} розміщень</span>
      <div class="row-actions"><button data-action="toggle-archive" title="${asset.archived ? 'Повернути з архіву' : 'Архівувати'}"><i data-lucide="${asset.archived ? 'archive-restore' : 'archive'}"></i></button></div>
    </article>`).join('')}</div>` : emptyState('Файли не знайдено');
  }

  const emptyState = (message) => `<div class="empty-state">${escapeHtml(message)}</div>`;

  const projectSlug = (value) => {
    const base = String(value || '').toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `project-${Date.now()}`;
    let slug = base;
    let suffix = 2;
    while (state.projects.some(project => project.id === slug)) slug = `${base}-${suffix++}`;
    return slug;
  };

  const emptySectionOrders = () => ({ before: 0, process: 0, works: 0, video: 0 });
  const canPublishProjectSection = section => section === 'works' || section === 'video';
  const sectionOptions = (section, mediaType) => {
    const sections = mediaType === 'video'
      ? [['video', 'Відео']]
      : [['before', 'До'], ['process', 'Процес'], ['works', 'Роботи']];
    return sections.map(([value, label]) => `<option value="${value}" ${section === value ? 'selected' : ''}>${label}</option>`).join('');
  };

  function projectMediaEditor(project) {
    const assets = assetMap();
    const items = state.projectMedia
      .filter(item => item.project_id === project.id)
      .sort((a, b) => a.sort_order - b.sort_order);
    if (!items.length) return '<div class="project-media-empty">У проєкті поки немає матеріалів.</div>';
    return `<fieldset class="project-media-field">
      <legend>Матеріали проєкту <small>${items.length}</small></legend>
      <div class="project-media-list">${items.map(item => {
        const asset = assets.get(item.asset_id);
        const isImage = asset?.media_type === 'image';
        const galleryType = asset?.media_type === 'video' ? 'video' : 'static';
        const inGallery = state.gallery.some(entry => entry.asset_id === item.asset_id && entry.gallery_type === galleryType);
        return `<article class="project-media-item" data-project-media-id="${item.id}" data-asset-id="${item.asset_id}" data-removed="false">
          <img src="${escapeHtml(posterFor(asset))}" alt="" loading="lazy">
          <div class="project-media-fields">
            <label>Розділ<select data-field="section">${sectionOptions(item.section, asset?.media_type)}</select></label>
            <label>Назва українською<input data-field="title_ua" value="${escapeHtml(item.title_ua)}"></label>
            <label>Назва англійською<input data-field="title_en" value="${escapeHtml(item.title_en)}"></label>
            <label>Підпис українською<textarea data-field="caption_ua">${escapeHtml(item.caption_ua)}</textarea></label>
            <label>Підпис англійською<textarea data-field="caption_en">${escapeHtml(item.caption_en)}</textarea></label>
            ${asset && !asset.archived && !inGallery ? `<div class="check-row"><label><input type="checkbox" data-add-existing-gallery ${canPublishProjectSection(item.section) ? '' : 'disabled'}> Також додати в ${galleryType === 'video' ? 'AI Video' : 'AI Static Creatives'}</label></div>` : ''}
          </div>
          <div class="project-media-actions">
            <button type="button" data-project-media-action="up" title="Вище"><i data-lucide="arrow-up"></i></button>
            <button type="button" data-project-media-action="down" title="Нижче"><i data-lucide="arrow-down"></i></button>
            ${isImage ? '<button type="button" data-project-media-action="cover" title="Зробити обкладинкою"><i data-lucide="image"></i></button>' : ''}
            <button class="danger" type="button" data-project-media-action="remove" title="Прибрати з проєкту"><i data-lucide="trash-2"></i></button>
          </div>
        </article>`;
      }).join('')}</div>
      <small class="project-media-help">Зміни порядку, розділів і підписів застосуються після збереження проєкту.</small>
    </fieldset>`;
  }

  function projectFields(project = null) {
    const imageAssets = state.assets.filter(asset => asset.media_type === 'image' && !asset.archived);
    const coverOptions = imageAssets.map(asset => `<option value="${asset.id}" ${asset.id === project?.cover_asset_id ? 'selected' : ''}>${escapeHtml(fileName(asset.source_url))}</option>`).join('');
    return `
      <input type="hidden" name="kind" value="project"><input type="hidden" name="id" value="${escapeHtml(project?.id || '')}">
      <label>Назва українською<input name="name_ua" required value="${escapeHtml(project?.name_ua || '')}"></label>
      <label>Назва англійською<input name="name_en" required value="${escapeHtml(project?.name_en || '')}"></label>
      <label>Опис українською<textarea name="description_ua">${escapeHtml(project?.description_ua || '')}</textarea></label>
      <label>Опис англійською<textarea name="description_en">${escapeHtml(project?.description_en || '')}</textarea></label>
      <label>Інструменти <small>необов'язково</small><select data-project-tool-picker>
        <option value="">Вибрати зі списку</option>
        ${projectToolPresets.map(tool => `<option value="${escapeHtml(tool)}">${escapeHtml(tool)}</option>`).join('')}
      </select></label>
      <label>Інструменти проєкту <small>можна вписати свої через кому або з нового рядка</small><textarea name="tools" rows="2" placeholder="Photoshop, Kling, CapCut">${escapeHtml((project?.tools || []).join(', '))}</textarea></label>
      <fieldset class="category-field"><legend>Ніші проєкту</legend><div class="category-options">${categoryOptions('niches', project?.niches || [])}</div><small class="project-media-help">Ніші застосовуються до матеріалів проєкту, доданих до AI Static Creatives або AI Video.</small></fieldset>
      <label>Обкладинка з медіатеки <small>лише фото</small><select name="cover_asset_id"><option value="">Не обрано</option>${coverOptions}</select></label>
      <label class="upload-zone" data-dropzone>Або завантажити нову обкладинку <small>Перетягніть одне фото сюди або виберіть файл.</small><input name="cover_file" type="file" accept="image/*"><small>Обкладинка автоматично потрапить у Cloudinary і медіатеку.</small></label>
      <label class="upload-zone" data-dropzone>Додати фото та відео до проєкту<small>Перетягніть файли сюди або виберіть їх з комп'ютера.</small><input name="project_files" type="file" accept="image/*,video/*" multiple></label>
      <div class="pending-files" data-pending-files hidden></div>
      <div class="check-row"><label><input name="published" type="checkbox" ${project?.published !== false ? 'checked' : ''}> Опубліковано</label><label><input name="featured" type="checkbox" ${project?.featured ? 'checked' : ''}> На головній</label></div>
      ${project ? projectMediaEditor(project) : ''}`;
  }

  function openNewProjectEditor() {
    $('#dialog-title').textContent = 'Новий проєкт';
    $('#edit-fields').innerHTML = projectFields();
    $('#save-edit').textContent = 'Створити проєкт';
    $('#edit-dialog').showModal();
    refreshIcons();
  }

  function openProjectEditor(project) {
    $('#dialog-title').textContent = project.name_ua;
    $('#edit-fields').innerHTML = projectFields(project);
    $('#save-edit').textContent = 'Зберегти';
    $('#edit-dialog').showModal();
    refreshIcons();
  }

  function openGalleryEditor(item) {
    $('#dialog-title').textContent = item.title_ua || titles[item.gallery_type];
    $('#edit-fields').innerHTML = `
      <input type="hidden" name="kind" value="gallery"><input type="hidden" name="id" value="${item.id}">
      <label>Назва українською<input name="title_ua" value="${escapeHtml(item.title_ua)}"></label>
      <label>Назва англійською<input name="title_en" value="${escapeHtml(item.title_en)}"></label>
      <label>Підпис українською<textarea name="caption_ua">${escapeHtml(item.caption_ua)}</textarea></label>
      <label>Підпис англійською<textarea name="caption_en">${escapeHtml(item.caption_en)}</textarea></label>
      ${item.gallery_type === 'video' ? videoPosterField(Boolean(assetMap().get(item.asset_id)?.poster_url)) : ''}
      <fieldset class="category-field"><legend>Категорії</legend><div class="category-options">${categoryOptions('categories', item.categories || [])}</div></fieldset>
      <div class="check-row"><label><input name="published" type="checkbox" ${item.published ? 'checked' : ''}> Видима</label><label><input name="featured" type="checkbox" ${item.featured ? 'checked' : ''}> На головній</label></div>`;
    $('#edit-dialog').showModal();
    refreshIcons();
  }

  const pendingFiles = new WeakMap();

  function queueProjectFiles(input, files) {
    const entries = pendingFiles.get(input) || [];
    entries.push(...files.map(file => ({ file, section: file.type.startsWith('video/') ? 'video' : 'works', addToGallery: false })));
    pendingFiles.set(input, entries);
    renderPendingFiles(input);
  }

  function renderPendingFiles(input) {
    const list = input.closest('form').querySelector('[data-pending-files]');
    const entries = pendingFiles.get(input) || [];
    list.hidden = !entries.length;
    list.innerHTML = entries.map(({file, section, addToGallery}, index) => `
      <div class="pending-file">
        <span class="pending-file-name">${escapeHtml(file.name)}</span>
        <button type="button" data-remove-pending="${index}" aria-label="Прибрати файл: ${escapeHtml(file.name)}">×</button>
        ${file.type.startsWith('video/') ? '' : `<label>Розділ<select data-section-pending="${index}">${sectionOptions(section, 'image')}</select></label>`}
        <label><input type="checkbox" data-publish-pending="${index}" ${addToGallery ? 'checked' : ''} ${canPublishProjectSection(section) ? '' : 'disabled'}>
        Також додати в ${file.type.startsWith('video/') ? 'AI Video' : 'AI Static Creatives'}</label>
      </div>`).join('');
  }

  function acceptUploadFiles(input, files) {
    const accepted = input.accept.split(',').map(type => type.trim().replace(/\*$/, ''));
    if (!input.multiple && files.length !== 1) {
      showToast('Для цього поля оберіть один файл.', true);
      return false;
    }
    if (files.some(file => !file.size || !accepted.some(type => file.type.startsWith(type)))) {
      showToast('Оберіть непорожній файл потрібного типу: фото або відео, залежно від поля.', true);
      return false;
    }
    return true;
  }

  function projectGalleryPublisher() {
    const placed = new Set(state.gallery.map(item => `${item.asset_id}:${item.gallery_type}`));
    const orders = { static: 0, video: 0 };
    for (const item of state.gallery) orders[item.gallery_type] = Math.max(orders[item.gallery_type], item.sort_order + 1);
    return async (asset, captions) => {
      const galleryType = asset.media_type === 'video' ? 'video' : 'static';
      const key = `${asset.id}:${galleryType}`;
      if (placed.has(key)) return;
      const { error } = await client.from('gallery_items').upsert({
        asset_id: asset.id,
        gallery_type: galleryType,
        ...captions,
        categories: [],
        sort_order: orders[galleryType]++,
        published: true,
        featured: false
      }, { onConflict: 'asset_id,gallery_type', ignoreDuplicates: true });
      if (error) throw error;
      placed.add(key);
    };
  }

  async function addFilesToProject(projectId, files, projectName, sectionOrders, publishToGallery) {
    for (let index = 0; index < files.length; index += 1) {
      const { file, section, addToGallery } = files[index];
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        throw new Error(`Файл ${file.name} не є зображенням або відео.`);
      }
      const upload = await uploadToCloudinary(file, percent => {
        $('#save-edit').textContent = `Файл ${index + 1}/${files.length}: ${percent}%`;
      });
      const asset = await saveUploadedAsset(upload, `${projectName} — ${file.name}`);
      const title = file.name.replace(/\.[^.]+$/, '');
      const { error } = await client.from('project_media').upsert({
        project_id: projectId,
        asset_id: asset.id,
        section,
        title_ua: title,
        title_en: title,
        sort_order: sectionOrders[section]++,
        published: true
      }, { onConflict: 'project_id,asset_id,section' });
      if (error) throw error;

      if (addToGallery && canPublishProjectSection(section)) await publishToGallery(asset, { title_ua: title, title_en: title });
    }
  }

  const projectMediaTextFields = ['title_ua', 'title_en', 'caption_ua', 'caption_en'];
  function galleryTextPatch(previous, gallery, asset, text) {
    const withoutExtension = value => String(value || '').replace(/\.[^.]+$/, '');
    const fileTitles = [asset?.original_filename, asset?.alt_ua, asset?.alt_en]
      .filter(Boolean)
      .flatMap(value => [value, withoutExtension(value)]);
    return Object.fromEntries(projectMediaTextFields.filter(field => {
      const current = gallery[field] || '';
      if (current === text[field]) return false;
      if ((previous[field] || '') !== text[field]) return true;
      // Repair filenames copied to the gallery before text edits were synchronized.
      return field.startsWith('title_') && Boolean(text[field]) &&
        fileTitles.some(title => title === current || title.endsWith(` — ${current}`));
    }).map(field => [field, text[field]]));
  }

  async function saveProjectMediaChanges(publishToGallery) {
    const rows = [...document.querySelectorAll('.project-media-item')];
    const removedIds = rows
      .filter(row => row.dataset.removed === 'true')
      .map(row => row.dataset.projectMediaId);
    if (removedIds.length) {
      const { error } = await client.from('project_media').delete().in('id', removedIds);
      if (error) throw error;
    }
    const sectionOrders = emptySectionOrders();
    const toPublish = [];
    const toSync = new Map();
    const assets = assetMap();
    const previousRows = new Map(state.projectMedia.map(item => [String(item.id), item]));
    const galleryRows = new Map(state.gallery.map(item => [`${item.asset_id}:${item.gallery_type}`, item]));
    const updates = rows.filter(row => row.dataset.removed !== 'true').map(row => {
      const section = row.querySelector('[data-field="section"]').value;
      const payload = {
        section,
        title_ua: row.querySelector('[data-field="title_ua"]').value.trim(),
        title_en: row.querySelector('[data-field="title_en"]').value.trim(),
        caption_ua: row.querySelector('[data-field="caption_ua"]').value.trim(),
        caption_en: row.querySelector('[data-field="caption_en"]').value.trim(),
        sort_order: sectionOrders[section]++
      };
      if (canPublishProjectSection(section)) {
        const [assetId, rowId] = [row.dataset.assetId, row.dataset.projectMediaId];
        const asset = assets.get(assetId);
        const gallery = galleryRows.get(`${assetId}:${section === 'video' ? 'video' : 'static'}`);
        const captions = Object.fromEntries(projectMediaTextFields.map(field => [field, payload[field]]));
        if (gallery && previousRows.has(rowId)) {
          const patch = galleryTextPatch(previousRows.get(rowId), gallery, asset, captions);
          if (Object.keys(patch).length) toSync.set(gallery.id, { ...toSync.get(gallery.id), ...patch });
        } else if (row.querySelector('[data-add-existing-gallery]')?.checked) {
          toPublish.push([assetId, captions]);
        }
      }
      return client.from('project_media').update(payload).eq('id', row.dataset.projectMediaId);
    });
    const results = await Promise.all(updates);
    const failed = results.find(result => result.error);
    if (failed) throw failed.error;
    for (const [id, patch] of toSync) {
      const { error } = await client.from('gallery_items').update(patch).eq('id', id);
      if (error) throw error;
    }
    for (const [assetId, captions] of toPublish) {
      const asset = assets.get(assetId);
      if (asset && !asset.archived) await publishToGallery(asset, captions);
    }
    return sectionOrders;
  }

  const parseProjectTools = value => [...new Set(value.split(/[,\n]/).map(tool => tool.trim()).filter(Boolean))];

  async function saveEdit(formData) {
    const kind = formData.get('kind');
    const id = formData.get('id');
    if (kind === 'project') {
      const input = $('#edit-form [name="project_files"]');
      const projectFiles = (pendingFiles.get(input) || []).map(entry => ({ ...entry }));
      let coverAssetId = formData.get('cover_asset_id');
      const coverFile = formData.get('cover_file');
      if (coverFile?.size) {
        const upload = await uploadToCloudinary(coverFile, percent => { $('#save-edit').textContent = `Завантаження ${percent}%`; });
        const uploadedAsset = await saveUploadedAsset(upload, `${formData.get('name_ua').trim()} cover`);
        coverAssetId = uploadedAsset.id;
      }
      const payload = {
        name_ua: formData.get('name_ua').trim(), name_en: formData.get('name_en').trim(),
        description_ua: formData.get('description_ua').trim(), description_en: formData.get('description_en').trim(),
        tools: parseProjectTools(formData.get('tools')),
        ...(portfolioCategories.length ? { niches: formData.getAll('niches') } : {}),
        cover_asset_id: coverAssetId, published: formData.has('published'), featured: formData.has('featured')
      };
      if (!coverAssetId) throw new Error('Оберіть або завантажте обкладинку проєкту.');
      let request;
      let projectId = id;
      if (id) {
        request = client.from('projects').update(payload).eq('id', id);
      } else {
        const maxOrder = Math.max(-1, ...state.projects.map(project => project.sort_order));
        projectId = projectSlug(payload.name_en);
        request = client.from('projects').insert({
          id: projectId,
          ...payload,
          sort_order: maxOrder + 1
        });
      }
      const { error } = await request;
      if (error) throw error;
      const publishToGallery = projectGalleryPublisher();
      const sectionOrders = id ? await saveProjectMediaChanges(publishToGallery) : emptySectionOrders();
      if (projectFiles.length) {
        await addFilesToProject(projectId, projectFiles, payload.name_ua, sectionOrders, publishToGallery);
      }
    } else {
      const item = state.gallery.find(item => String(item.id) === id);
      if (item?.gallery_type === 'video') {
        await saveVideoPoster(item.asset_id, formData.get('video_poster'), formData.has('reset_video_poster'),
          percent => { $('#save-edit').textContent = `Обкладинка: ${percent}%`; });
      }
      const payload = {
        title_ua: formData.get('title_ua').trim(), title_en: formData.get('title_en').trim(),
        caption_ua: formData.get('caption_ua').trim(), caption_en: formData.get('caption_en').trim(),
        categories: formData.getAll('categories'),
        published: formData.has('published'), featured: formData.has('featured')
      };
      const { error } = await client.from('gallery_items').update(payload).eq('id', id);
      if (error) throw error;
    }
    showToast('Зміни збережено');
    await loadData();
  }

  async function moveItem(id, direction) {
    const list = state.view === 'projects'
      ? [...state.projects].sort((a, b) => a.sort_order - b.sort_order)
      : state.gallery.filter(x => x.gallery_type === state.view).sort((a, b) => a.sort_order - b.sort_order);
    const index = list.findIndex(item => item.id === id);
    const otherIndex = index + direction;
    if (index < 0 || otherIndex < 0 || otherIndex >= list.length) return;
    const current = list[index], other = list[otherIndex];
    const table = state.view === 'projects' ? 'projects' : 'gallery_items';
    const [one, two] = await Promise.all([
      client.from(table).update({ sort_order: other.sort_order }).eq('id', current.id),
      client.from(table).update({ sort_order: current.sort_order }).eq('id', other.id)
    ]);
    if (one.error || two.error) throw one.error || two.error;
    await loadData();
  }

  async function removeGallery(id) {
    if (!confirm('Прибрати роботу з цього розділу? Сам файл залишиться у медіатеці та Cloudinary.')) return;
    const { error } = await client.from('gallery_items').delete().eq('id', id);
    if (error) throw error;
    showToast('Роботу прибрано з розділу');
    await loadData();
  }

  async function toggleArchive(id) {
    const asset = state.assets.find(item => item.id === id);
    const { error } = await client.from('media_assets').update({ archived: !asset.archived, public_visible: asset.archived }).eq('id', id);
    if (error) throw error;
    showToast(asset.archived ? 'Файл повернено з архіву' : 'Файл архівовано');
    await loadData();
  }

  async function addWork(form) {
    const type = $('#add-type').value;
    let url = $('#add-url').value.trim();
    const file = $('#add-file').files[0];
    const title = $('#add-title').value.trim();
    const poster = form.elements.video_poster?.files[0];
    const categories = new FormData(form).getAll('categories');
    if (!file && !url) throw new Error('Оберіть файл з комп\'ютера або вставте готове посилання.');
    let asset;
    if (file) {
      const expectedType = type === 'video' ? 'video/' : 'image/';
      if (!file.type.startsWith(expectedType)) throw new Error(type === 'video' ? 'Для розділу Video оберіть відеофайл.' : 'Для розділу Static оберіть зображення.');
      const upload = await uploadToCloudinary(file, percent => { $('#upload-status').textContent = `Завантаження у Cloudinary: ${percent}%`; });
      asset = await saveUploadedAsset(upload, title);
      url = upload.secure_url;
    } else {
      const mediaType = type === 'video' ? 'video' : 'image';
      const result = await client.from('media_assets')
        .upsert({ source_url: url, media_type: mediaType, alt_ua: title, alt_en: title, archived: false, public_visible: true }, { onConflict: 'source_url' })
        .select().single();
      if (result.error) throw result.error;
      asset = result.data;
    }
    if (type === 'video') await saveVideoPoster(asset.id, poster, false, percent => {
      $('#upload-status').textContent = `Обкладинка: ${percent}%`;
    });
    const maxOrder = Math.max(-1, ...state.gallery.filter(x => x.gallery_type === type).map(x => x.sort_order));
    const { error } = await client.from('gallery_items').upsert({
      asset_id: asset.id, gallery_type: type, title_ua: title, title_en: title,
      categories, sort_order: maxOrder + 1, published: true, featured: false
    }, { onConflict: 'asset_id,gallery_type' });
    if (error) throw error;
    form.reset();
    $('#upload-status').textContent = 'Оберіть файл або вставте вже готове посилання. Повторний файл не дублюється.';
    $('#add-dialog').close();
    showToast('Роботу додано');
    await loadData();
  }

  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    $('#login-error').textContent = '';
    const button = event.submitter;
    button.disabled = true;
    const originalLabel = button.textContent;
    button.textContent = 'Вхід...';
    try {
      const request = client.auth.signInWithPassword({ email: $('#login-email').value.trim(), password: $('#login-password').value });
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Сервер не відповідає. Перевірте інтернет і спробуйте ще раз.')), 15000));
      const { data, error } = await Promise.race([request, timeout]);
      if (error) throw error;
      await showAdmin(data.user);
    } catch (error) {
      $('#login-error').textContent = error.message === 'Invalid login credentials' ? 'Невірний email або пароль.' : error.message;
    } finally { button.disabled = false; button.textContent = originalLabel; }
  });

  $('#logout-btn').addEventListener('click', async () => { await client.auth.signOut(); location.reload(); });
  $('#admin-nav').addEventListener('click', event => {
    const button = event.target.closest('[data-view]');
    if (!button) return;
    state.view = button.dataset.view;
    state.query = '';
    $('#search-input').value = '';
    document.querySelectorAll('.nav-btn').forEach(item => item.classList.toggle('active', item === button));
    render();
  });
  $('#search-input').addEventListener('input', event => { state.query = event.target.value; render(); });
  $('#add-btn').addEventListener('click', () => {
    if (state.view === 'projects') {
      openNewProjectEditor();
      return;
    }
    $('#add-type').value = state.view;
    setAddFileType(state.view);
    $('#add-category-options').innerHTML = categoryOptions('categories');
    $('#add-dialog').showModal();
    refreshIcons();
  });
  function setAddFileType(type) {
    const input = $('#add-file');
    const posterField = $('#add-video-poster');
    posterField.hidden = type !== 'video';
    if (type === 'video') {
      if (!posterField.firstElementChild) posterField.innerHTML = videoPosterField();
    } else posterField.replaceChildren();
    input.accept = type === 'video' ? 'video/*' : 'image/*';
    if (input.files[0] && !input.files[0].type.startsWith(input.accept.slice(0, -1))) input.value = '';
  }
  $('#add-type').addEventListener('change', event => {
    setAddFileType(event.target.value);
  });
  $('#list-order').addEventListener('change', event => {
    state.listOrder = event.target.value;
    render();
  });
  document.addEventListener('change', event => {
    const input = event.target;
    if (input.matches('[data-project-tool-picker]') && input.value) {
      const field = input.form.elements.tools;
      field.value = parseProjectTools(`${field.value}\n${input.value}`).join(', ');
      input.value = '';
    } else if (input.matches('[data-section-pending]')) {
      const picker = input.closest('form').elements.project_files;
      const entry = pendingFiles.get(picker)[Number(input.dataset.sectionPending)];
      entry.section = input.value;
      const checkbox = input.closest('.pending-file').querySelector('[data-publish-pending]');
      checkbox.disabled = !canPublishProjectSection(entry.section);
      if (checkbox.disabled) entry.addToGallery = checkbox.checked = false;
    } else if (input.matches('.project-media-item [data-field="section"]')) {
      const checkbox = input.closest('.project-media-item').querySelector('[data-add-existing-gallery]');
      if (checkbox) {
        checkbox.disabled = !canPublishProjectSection(input.value);
        if (checkbox.disabled) checkbox.checked = false;
      }
    } else if (input.matches('[data-publish-pending]')) {
      const picker = input.closest('form').elements.project_files;
      pendingFiles.get(picker)[Number(input.dataset.publishPending)].addToGallery = input.checked;
    } else if (input.matches('[data-dropzone] input[type="file"]') && input.files.length) {
      const files = [...input.files];
      if (!acceptUploadFiles(input, files)) input.value = '';
      else if (input.name === 'project_files') {
        queueProjectFiles(input, files);
        input.value = '';
      }
    }
  });
  document.addEventListener('dragover', event => {
    if (!event.dataTransfer?.types.includes('Files') || !$('dialog[open]')) return;
    event.preventDefault();
    const zone = event.target.closest('dialog[open] [data-dropzone]');
    const active = $('dialog[open] .upload-zone.is-dragover');
    if (active !== zone) active?.classList.remove('is-dragover');
    zone?.classList.add('is-dragover');
    event.dataTransfer.dropEffect = zone ? 'copy' : 'none';
  });
  document.addEventListener('dragleave', event => {
    const zone = event.target.closest('[data-dropzone]');
    if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('is-dragover');
  });
  document.addEventListener('drop', event => {
    if (!event.dataTransfer?.types.includes('Files') || !$('dialog[open]')) return;
    event.preventDefault();
    const zone = event.target.closest('dialog[open] [data-dropzone]');
    $('dialog[open] .upload-zone.is-dragover')?.classList.remove('is-dragover');
    if (!zone) return;
    const input = zone.querySelector('input[type="file"]');
    const files = [...event.dataTransfer.files];
    if (!files.length || !acceptUploadFiles(input, files)) return;
    if (input.name === 'project_files') queueProjectFiles(input, files);
    else input.files = event.dataTransfer.files;
  });
  document.addEventListener('click', event => {
    const closeButton = event.target.closest('[data-close-dialog]');
    if (closeButton) closeButton.closest('dialog')?.close();
  });

  $('#edit-fields').addEventListener('click', event => {
    const remove = event.target.closest('[data-remove-pending]');
    if (remove) {
      const picker = remove.closest('form').elements.project_files;
      pendingFiles.get(picker).splice(Number(remove.dataset.removePending), 1);
      renderPendingFiles(picker);
      return;
    }
    const button = event.target.closest('[data-project-media-action]');
    if (!button) return;
    const row = button.closest('.project-media-item');
    const list = row.closest('.project-media-list');
    const activeRows = [...list.querySelectorAll('.project-media-item')]
      .filter(item => item.dataset.removed !== 'true');
    const index = activeRows.indexOf(row);
    const action = button.dataset.projectMediaAction;
    if (action === 'up' && index > 0) list.insertBefore(row, activeRows[index - 1]);
    if (action === 'down' && index >= 0 && index < activeRows.length - 1) list.insertBefore(activeRows[index + 1], row);
    if (action === 'cover') {
      const coverSelect = $('#edit-fields [name="cover_asset_id"]');
      coverSelect.value = row.dataset.assetId;
      showToast('Обкладинку обрано. Натисніть «Зберегти».');
    }
    if (action === 'remove') {
      row.dataset.removed = 'true';
      row.hidden = true;
      showToast('Матеріал буде прибрано з проєкту після збереження');
    }
  });

  $('#content').addEventListener('click', async event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const id = button.closest('[data-id]').dataset.id;
    try {
      if (button.dataset.action === 'edit-project') openProjectEditor(state.projects.find(item => item.id === id));
      if (button.dataset.action === 'edit-gallery') openGalleryEditor(state.gallery.find(item => item.id === id));
      if (button.dataset.action === 'move-up') await moveItem(id, -1);
      if (button.dataset.action === 'move-down') await moveItem(id, 1);
      if (button.dataset.action === 'remove-gallery') await removeGallery(id);
      if (button.dataset.action === 'toggle-archive') await toggleArchive(id);
    } catch (error) { showToast(error.message, true); }
  });

  $('#edit-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('#save-edit');
    button.disabled = true;
    try { await saveEdit(new FormData(event.currentTarget)); $('#edit-dialog').close(); }
    catch (error) { showToast(error.message, true); }
    finally { button.disabled = false; button.textContent = 'Зберегти'; }
  });
  $('#add-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try { await addWork(event.currentTarget); }
    catch (error) { showToast(error.message, true); }
    finally { button.disabled = false; }
  });

  async function init() {
    refreshIcons();
    const { data: { session } } = await client.auth.getSession();
    if (!session) return;
    try { await showAdmin(session.user); }
    catch (error) { await client.auth.signOut(); $('#login-error').textContent = error.message; }
  }
  init().catch(error => { $('#login-error').textContent = error.message; });
})();
