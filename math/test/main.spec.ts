import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { bootstrap } from '../src/main';
import 'dotenv/config';

jest.mock('@nestjs/core', () => ({
  ...jest.requireActual('@nestjs/core'),
  NestFactory: {
    createMicroservice: jest.fn().mockReturnValue({
      listen: jest.fn().mockReturnValue(undefined),
    }),
  },
}));

describe('Main', () => {
  it('should create and bootstrap the application', async () => {
    await bootstrap();
    expect(NestFactory.createMicroservice).toHaveBeenCalled();

    const appInstance = await NestFactory.createMicroservice(AppModule);
    expect(appInstance.listen).toHaveBeenCalled();
  });
});
