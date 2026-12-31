import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@financial-dashboard/shared-transactions';
import { ServerStatusService } from '../services/server-status.service';
import { RETRY_DELAY_MS, SLOW_REQUEST_MS, wakeUpInterceptor } from './wake-up.interceptor';

describe('wakeUpInterceptor', () => {
  const url = `${API_BASE_URL}/transactions`;
  const unavailable = { status: 503, statusText: 'Service Unavailable' };
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let status: ServerStatusService;

  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([wakeUpInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    status = TestBed.inject(ServerStatusService);
  });

  afterEach(() => {
    httpMock.verify();
    jest.useRealTimers();
  });

  it('retries a GET until the API answers', () => {
    const next = jest.fn();
    http.get(url).subscribe(next);

    httpMock.expectOne(url).flush(null, unavailable);
    jest.advanceTimersByTime(RETRY_DELAY_MS);
    httpMock.expectOne(url).flush('ok');

    expect(next).toHaveBeenCalledWith('ok');
  });

  it('retries the login', () => {
    const loginUrl = `${API_BASE_URL}/auth/login`;
    http.post(loginUrl, {}).subscribe();

    httpMock.expectOne(loginUrl).error(new ProgressEvent('error'));
    jest.advanceTimersByTime(RETRY_DELAY_MS);

    httpMock.expectOne(loginUrl).flush({});
  });

  it('does not repeat a POST that creates data', () => {
    const error = jest.fn();
    http.post(url, {}).subscribe({ error });

    httpMock.expectOne(url).flush(null, unavailable);
    jest.advanceTimersByTime(RETRY_DELAY_MS);

    httpMock.expectNone(url);
    expect(error).toHaveBeenCalled();
  });

  it('does not retry other errors, such as wrong credentials', () => {
    const error = jest.fn();
    http.get(url).subscribe({ error });

    httpMock.expectOne(url).flush(null, { status: 401, statusText: 'Unauthorized' });
    jest.advanceTimersByTime(RETRY_DELAY_MS);

    httpMock.expectNone(url);
    expect(error).toHaveBeenCalled();
  });

  it('reports that the API is waking up only while a slow request is pending', () => {
    http.get(url).subscribe();
    expect(status.waking()).toBe(false);

    jest.advanceTimersByTime(SLOW_REQUEST_MS);
    expect(status.waking()).toBe(true);

    httpMock.expectOne(url).flush('ok');
    expect(status.waking()).toBe(false);
  });
});
