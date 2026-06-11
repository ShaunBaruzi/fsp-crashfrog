import { getProtoPath } from '@flutter-global/fsp-core-common';
import { MATH_ENGINE_METADATA } from '@flutter-global/fsp-core-common/dist/constants/proto/v1.0/metadata';
import { Metadata, MetadataOptions, MetadataValue } from '@grpc/grpc-js';

export const getProtoDirFromCommonPackage = (): string => {
  const gcsProtoPath = getProtoPath('v1.0', MATH_ENGINE_METADATA.name);
  return gcsProtoPath.substring(0, gcsProtoPath.lastIndexOf(`${MATH_ENGINE_METADATA.name}.proto`));
};

/**
 *
 * @param metadata The metadata object to build.
 * @param metadataProperties The properties to set on the metadata object.
 * @returns void
 */
export function buildGRPCMetadata(metadata: Metadata, metadataProperties: MetadataOptions): void {
  for (const property of Object.keys(metadataProperties) as Array<keyof MetadataOptions>) {
    const propertyValue: MetadataValue = metadataProperties[property] as unknown as MetadataValue;

    metadata.set(property, propertyValue);
  }
}
