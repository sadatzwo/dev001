const axios = require('axios');
const cheerio = require('cheerio');

axios.get('https://www.jpx.co.jp/markets/statistics-equities/misc/01.html')
  .then(res => {
    const $ = cheerio.load(res.data);
    $('a').each((i, el) => {
      const href = $(el).attr('href');
      if (href && (href.includes('.xls') || href.includes('.xlsx'))) {
        console.log(href);
      }
    });
  })
  .catch(console.error);
