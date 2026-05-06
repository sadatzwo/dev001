const axios = require('axios');
const xlsx = require('xlsx');

async function test() {
  const url = 'https://www.jpx.co.jp/listing/event-schedules/financial-announcement/tvdivq0000001ofb-att/kessan.xlsx';
  try {
    const res = await axios.get(url, { responseType: 'arraybuffer' });
    const wb = xlsx.read(res.data, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const data = xlsx.utils.sheet_to_json(ws);
    console.log(data.slice(0, 5));
  } catch (err) {
    console.error(err);
  }
}

test();
