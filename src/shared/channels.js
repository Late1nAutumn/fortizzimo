// IPC channel names. Renderer -> Main (invoke) and Main -> Renderer (events).

export const CH = Object.freeze({
  APP_GET_INFO: 'app:getInfo',
  APP_OPEN_LOGS_DIR: 'app:openLogsDir',
  APP_RESET_ALL: 'app:resetAll',
  WINDOW_SET_TITLEBAR_COLORS: 'window:setTitleBarColors',
  DIALOG_PICK_FOLDER: 'dialog:pickFolder',

  LIBRARY_LIST: 'library:list',
  LIBRARY_ADD: 'library:add',
  LIBRARY_REMOVE: 'library:remove',
  LIBRARY_SET_EXCLUSIONS: 'library:setExclusions',
  LIBRARY_LIST_SUBDIRS: 'library:listSubdirs',
  LIBRARY_VERIFY_REMAP: 'library:verifyRemap',
  LIBRARY_REMAP: 'library:remap',
  LIBRARY_REFRESH_STATUS: 'library:refreshStatus',

  SCAN_START: 'scan:start',
  SCAN_CANCEL: 'scan:cancel',
  SCAN_GET_ERRORS: 'scan:getErrors',
  SCAN_GET_STATE: 'scan:getState',

  BROWSE_ALBUMS: 'browse:albums',
  BROWSE_ALBUM: 'browse:album',
  BROWSE_ARTISTS: 'browse:artists',
  BROWSE_ARTIST_ALBUMS: 'browse:artistAlbums',
  BROWSE_TRACKS: 'browse:tracks',
  TRACK_DETAILS: 'track:details',
  SEARCH_QUERY: 'search:query',

  CUE_PREVIEW: 'cue:preview',
  CUE_SET_ENCODING: 'cue:setEncoding',

  PLAYLIST_LIST: 'playlist:list',
  PLAYLIST_CREATE: 'playlist:create',
  PLAYLIST_RENAME: 'playlist:rename',
  PLAYLIST_DELETE: 'playlist:delete',
  PLAYLIST_ENTRIES: 'playlist:entries',
  PLAYLIST_ADD: 'playlist:add',
  PLAYLIST_REMOVE_ENTRIES: 'playlist:removeEntries',
  PLAYLIST_REORDER: 'playlist:reorder',

  CATEGORY_TREE: 'category:tree',
  CATEGORY_CREATE: 'category:create',
  CATEGORY_RENAME: 'category:rename',
  CATEGORY_MOVE: 'category:move',
  CATEGORY_DELETE: 'category:delete',
  CATEGORY_DELETE_IMPACT: 'category:deleteImpact',
  CATEGORY_ASSIGN: 'category:assign',
  CATEGORY_ALBUMS: 'category:albums',
  CATEGORY_TRACKS: 'category:tracks',

  QUEUE_GET: 'queue:get',
  QUEUE_REPLACE: 'queue:replace',
  QUEUE_APPEND: 'queue:append',
  QUEUE_INSERT_NEXT: 'queue:insertNext',
  QUEUE_REMOVE: 'queue:remove',
  QUEUE_MOVE: 'queue:move',
  QUEUE_CLEAR: 'queue:clear',
  QUEUE_SAVE_AS_PLAYLIST: 'queue:saveAsPlaylist',

  PLAYER_PLAY: 'player:play',
  PLAYER_PAUSE: 'player:pause',
  PLAYER_TOGGLE: 'player:toggle',
  PLAYER_STOP: 'player:stop',
  PLAYER_NEXT: 'player:next',
  PLAYER_PREV: 'player:prev',
  PLAYER_SEEK: 'player:seek',
  PLAYER_SET_VOLUME: 'player:setVolume',
  PLAYER_SET_MUTE: 'player:setMute',
  PLAYER_SET_REPEAT: 'player:setRepeat',
  PLAYER_SET_SHUFFLE: 'player:setShuffle',
  PLAYER_GET_STATE: 'player:getState',

  AUDIO_LIST_DEVICES: 'audio:listDevices',
  AUDIO_SET_OUTPUT: 'audio:setOutput',

  SETTINGS_GET_ALL: 'settings:getAll',
  SETTINGS_SET: 'settings:set',
  COVER_ORIGINAL: 'cover:original',
  COVER_CANDIDATES: 'cover:candidates',
  COVER_SET: 'cover:set',
  COVER_RESET: 'cover:reset',
  TRACK_SHOW_IN_FOLDER: 'track:showInFolder',
});

export const EV = Object.freeze({
  LIBRARY_STATUS_CHANGED: 'library:statusChanged',
  LIBRARY_DATA_CHANGED: 'library:dataChanged',
  SCAN_PROGRESS: 'scan:progress',
  SCAN_FINISHED: 'scan:finished',
  PLAYER_STATE: 'player:state',
  PLAYER_ERROR: 'player:error',
  QUEUE_CHANGED: 'queue:changed',
  PLAYLIST_CHANGED: 'playlist:changed',
  CATEGORY_CHANGED: 'category:changed',
  AUDIO_DEVICES_CHANGED: 'audio:devicesChanged',
  AUDIO_VOLUME_RESTORED: 'audio:volumeRestored',
  TOAST: 'toast',
});

export const INVOKE_CHANNELS = Object.freeze(Object.values(CH));
export const EVENT_CHANNELS = Object.freeze(Object.values(EV));
