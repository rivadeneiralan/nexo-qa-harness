import { HttpClient } from '../../../http/client.js'
export class CatalogSummary {
  constructor(private http: HttpClient) {}
  search(query: string) {
    return this.http.send('GET', '/summary', 'summary.search', {
      params: { q: query },
      headers: { 'Accept-Language': 'es' },
    })
  }
}
