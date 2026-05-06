const axios = require('axios');
const xlsx = require('xlsx');

async function test() {
  try {
    const masterPageRes = await axios.get('https://www.jpx.co.jp/markets/statistics-equities/misc/01.html');
    const htmlMaster = masterPageRes.data;
    let masterLink = '';
    const linkRegex = /href="([^"]+\.xlsx?)"/g;
    let match;
    while ((match = linkRegex.exec(htmlMaster)) !== null) {
      masterLink = match[1];
    }
    console.log('Master link:', masterLink);

    const schedulePageRes = await axios.get('https://www.jpx.co.jp/listing/event-schedules/financial-announcement/index.html');
    const htmlSched = schedulePageRes.data;
    const scheduleLinks = [];
    linkRegex.lastIndex = 0;
    while ((match = linkRegex.exec(htmlSched)) !== null) {
      scheduleLinks.push(match[1]);
    }
    console.log('Schedule links:', scheduleLinks);
  } catch(e) {
    console.error(e)
  }
}
test();
