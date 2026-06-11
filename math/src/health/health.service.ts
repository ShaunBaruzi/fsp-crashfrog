import {
  HealthCheckResponse,
  HealthCheckResponse_ServingStatus,
} from '@flutter-global/fsp-platform-proto/dist/v1.0/health';
import { Injectable } from '@nestjs/common';
import { Observable, from } from 'rxjs';

@Injectable()
export class HealthService {
  public healthCheck = async (): Promise<HealthCheckResponse> => {
    return { status: HealthCheckResponse_ServingStatus.SERVING };
  };

  healthWatch(): Observable<HealthCheckResponse> {
    return new Observable<HealthCheckResponse>(subscriber => {
      from(
        (async (): Promise<HealthCheckResponse> => {
          return { status: HealthCheckResponse_ServingStatus.SERVING };
        })()
      ).subscribe({
        next: response => subscriber.next(response),
        error: err => subscriber.error(err),
        complete: () => subscriber.complete(),
      });
    });
  }
}
