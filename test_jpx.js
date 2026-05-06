const axios = require('axios');
const cheerio = require('cheerio');

axios.get('https://www.jpx.co.jp/listing/event-schedules/financial-announcement/index.html')
  .then(res => {
    const $ = cheerio.load(res.data);
    $('a').each((i, el) => {
      const href = $(el).attr('href');
      if (href && (href.includes('.xls') || href.includes('.csv') || href.includes('.pdf') || href.includes('.zip'))) {
        console.log(href);
      }
    });
  })
  .catch(console.error);
