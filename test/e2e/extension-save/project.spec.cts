const {test} = require('../extension-loader/fixtures.cts');
const {reopenSB3, dismissDownloadNotice} = require('../extension-loader/catalog.cts');
const {register} = require('../../../.host/extension-save-workbench/test/extension-save/scenarios.cts');

register(test, {reopenSB3, dismissDownloadNotice});
