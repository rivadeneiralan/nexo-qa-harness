import { HttpClient } from '../../http/client.js'
export class Catalog {
  constructor(private http: HttpClient) {}
  search(query: string) {
    return this.http.send('GET', '/products', 'catalog.search', { params: { q: query } })
  }
}
